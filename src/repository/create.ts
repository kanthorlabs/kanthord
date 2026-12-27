import { stringify } from "yaml";
import { z } from "zod";
import type { Failure, Refusal } from "../error.ts";
import { reachRepository } from "../git/reach.ts";
import { open } from "../store/open.ts";
import { absent, notFound } from "../store/store.ts";
import { addressSchema, nameFromAddress } from "./address.ts";
import { refuseConnection } from "./connection.ts";
import {
	parseRecord,
	type RepositoryEntry,
	repositoryNameSchema,
} from "./record.ts";
import { branchTemplateSchema, titleTemplateSchema } from "./template.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	address: z.string(),
	name: repositoryNameSchema.optional(),
	templateBranch: branchTemplateSchema.default("{type}/{project}/{task}"),
	templateTitle: titleTemplateSchema.default("{type}: {title}"),
});

type Request = {
	address: string;
	name: string | undefined;
	templateBranch: string | undefined;
	templateTitle: string | undefined;
};

const refuse = (failure: Failure): Refusal => ({ failure });

const refuseHost = (host: string) =>
	refuse({
		code: "error.repository.platform.unsupported",
		message: "The platform of this host is not supported.",
		detail: { host },
	});

const refuseTaken = (name: string) =>
	refuse({
		code: "error.repository.name.taken",
		message: "The store has a repository with this name.",
		detail: { name },
	});

const refuseUnreachable = (address: string) =>
	refuse({
		code: "error.repository.address.unreachable",
		message: "git cannot read the repository at this address.",
		detail: { address },
	});

const renderRecord = (record: Record<string, unknown>) => {
	const frontmatter = stringify(record, { lineWidth: 0, singleQuote: false });
	return `---\n${frontmatter}---\n`;
};

export const createRepository = async (
	url: string,
	request: Request,
): Promise<RepositoryEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const { address, templateBranch, templateTitle } = checkedRequest;
	const { host, platform } = z.parse(addressSchema, address);
	if (platform === undefined) return refuseHost(host);
	const name = checkedRequest.name ?? nameFromAddress(address);
	const store = open(checkedUrl);
	const recordFile = {
		kind: "repository",
		key: name,
		file: "record",
	} as const;
	const found = await store.get(recordFile).catch(() => undefined);
	if (found === undefined) return refuseConnection(checkedUrl);
	if (found !== notFound) return refuseTaken(name);
	if (!(await reachRepository(address))) return refuseUnreachable(address);
	const text = renderRecord({
		version: 1,
		name,
		address,
		platform,
		template_branch: templateBranch,
		template_title: templateTitle,
	});
	const entry = parseRecord(text, {
		key: name,
		file: store.locate(recordFile),
	});
	if ("failure" in entry) return entry;
	const written = await store
		.upsert(recordFile, text, { ifVersion: absent })
		.catch(() => undefined);
	if (written === undefined) return refuseConnection(checkedUrl);
	return written === "written" ? entry : refuseTaken(name);
};
