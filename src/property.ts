import { z } from "zod";

const errorSchema = z.instanceof(z.ZodError);

export const readProperty = (error: z.ZodError) => {
	const checkedError = z.parse(errorSchema, error);
	const [issue] = checkedError.issues;
	const pathList =
		issue?.code === "unrecognized_keys"
			? [...issue.path, ...issue.keys.slice(0, 1)]
			: (issue?.path ?? []);
	return pathList.map(String).join(".");
};
