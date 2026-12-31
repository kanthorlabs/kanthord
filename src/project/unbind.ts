import { z } from "zod";
import { keySchema } from "../key.ts";
import { bindingKindList } from "./binding.ts";
import { getProject } from "./get.ts";
import { type ProjectEntry, projectArgumentSchema } from "./record.ts";
import { writeState } from "./write.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	project: projectArgumentSchema,
	kind: z.enum(bindingKindList),
	binding: keySchema,
});

type Request = z.infer<typeof requestSchema>;

export const unbindProject = async (
	url: string,
	request: Request,
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const { project, ...change } = checkedRequest;
	const found = await getProject(checkedUrl, project);
	if ("failure" in found) return found;
	const { id } = found.project;
	const written = await writeState(checkedUrl, { id, change });
	if ("failure" in written) return written;
	return getProject(checkedUrl, id);
};
