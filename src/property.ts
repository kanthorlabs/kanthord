import { z } from "zod";

const errorSchema = z.instanceof(z.ZodError);

const listPath = (issue: z.core.$ZodIssue) =>
	issue.code === "unrecognized_keys"
		? issue.keys.map((key) => [...issue.path, key])
		: [issue.path];

export const listProperty = (error: z.ZodError) => {
	const checkedError = z.parse(errorSchema, error);
	const pathList = checkedError.issues.flatMap(listPath);
	const propertyList = pathList.map((path) => path.map(String).join("."));
	return [...new Set(propertyList)];
};

export const readProperty = (error: z.ZodError) => {
	const checkedError = z.parse(errorSchema, error);
	const [property = ""] = listProperty(checkedError);
	return property;
};
