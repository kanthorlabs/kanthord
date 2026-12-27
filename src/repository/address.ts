import { z } from "zod";
import { platformList, repositoryNameSchema } from "./record.ts";

const urlForm =
	// allow-regex: splits <scheme>://<authority>/<path> of the three schemes
	/^(?<scheme>ssh|https|file):\/\/(?<authority>[^/]*)\/(?<path>.*)$/;

const scpForm =
	// allow-regex: splits git@<host>:<path>
	/^git@(?<authority>\[[^\]/]*\]|[^/:]*):(?<path>.*)$/;

const hostForm =
	// allow-regex: a host is a name in lower case or an IPv6 address, and does not start with -
	/^(?:[a-z0-9_][a-z0-9._-]*|\[[0-9a-f:.]+\])$/;

const refusedCharacter =
	// allow-regex: no address has a control character, a space, a \, a query or a #
	/[\p{Cc} \\?#]/u;

const refusedPartList = ["", ".", ".."];

const gitEnding = ".git";

const partSchema = z.strictObject({
	host: z.string(),
	platform: z.enum(platformList).optional(),
	pathList: z.array(z.string()),
});

type AddressPart = z.infer<typeof partSchema>;

const findPlatform = (host: string) =>
	host === "github.com" || host.endsWith(".github.com")
		? ("github" as const)
		: undefined;

const splitAddress = (text: string): AddressPart | undefined => {
	if (refusedCharacter.test(text)) return undefined;
	const form = text.includes("://") ? urlForm : scpForm;
	const {
		scheme = "scp",
		authority = "",
		path,
	} = form.exec(text)?.groups ?? {};
	const user = scheme === "ssh" ? "git@" : "";
	if (path === undefined || !authority.startsWith(user)) return undefined;
	const host = authority.slice(user.length);
	const isHost = scheme === "file" ? host === "" : hostForm.test(host);
	const pathList = path.split("/");
	const isPath = pathList.every((part) => !refusedPartList.includes(part));
	if (!isHost || !isPath) return undefined;
	const url = scheme === "scp" ? `ssh://git@${host}/${path}` : text;
	if (URL.parse(url)?.href !== url) return undefined;
	const platform = scheme === "file" ? ("local" as const) : findPlatform(host);
	if (platform === "github" && pathList.length !== 2) return undefined;
	return { host, platform, pathList };
};

const joinName = ({ platform, pathList }: AddressPart) => {
	const [org, folder = ""] =
		platform === "local" ? ["local", pathList.at(-1)] : pathList;
	const bare = folder.endsWith(gitEnding)
		? folder.slice(0, -gitEnding.length)
		: folder;
	return `${org}/${bare}`.toLowerCase();
};

const hasName = (part: AddressPart) =>
	part.platform === undefined ||
	repositoryNameSchema.safeParse(joinName(part)).success;

export const addressSchema = z
	.string()
	.transform(splitAddress)
	.pipe(partSchema);

export const namedAddressSchema = addressSchema.refine(hasName);

export const nameFromAddress = (address: string) => {
	const checkedPart = z.parse(namedAddressSchema, address);
	return joinName(checkedPart);
};
