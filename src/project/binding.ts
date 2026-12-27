import { z } from "zod";
import { keySchema } from "../key.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { repositoryNameSchema } from "../repository/record.ts";

export const bindingKindList = ["repository", "llm"] as const;

const thinkingList = [
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max",
];

const isCommand = (text: string) =>
	text !== "" && !text.includes("\n") && !text.includes("\r");

const isModel = (text: string) => {
	const providerEnd = text.indexOf("/");
	const modelEnd = text.lastIndexOf(":");
	return (
		providerEnd > 0 &&
		modelEnd > providerEnd + 1 &&
		thinkingList.includes(text.slice(modelEnd + 1))
	);
};

export const commandSchema = z.string().refine(isCommand);

export const modelSchema = z.string().refine(isModel);

export const splitModel = (text: string) => {
	const checkedText = z.parse(modelSchema, text);
	const providerEnd = checkedText.indexOf("/");
	return {
		provider: checkedText.slice(0, providerEnd),
		modelId: checkedText.slice(providerEnd + 1, checkedText.lastIndexOf(":")),
	};
};

const splitEntry = (text: string) => {
	const [key, ...partList] = text.split("=");
	return [key, partList.join("=")];
};

const hasKeyOnce = (entryList: [string, string][]) =>
	new Set(entryList.map(([key]) => key)).size === entryList.length;

const entrySchema = z
	.string()
	.transform(splitEntry)
	.pipe(z.tuple([keySchema, commandSchema]));

export const regressionListSchema = z
	.array(entrySchema)
	.refine(hasKeyOnce)
	.transform((entryList) => Object.fromEntries(entryList));

const repositoryBindingSchema = z.strictObject({
	name: keySchema,
	repository: repositoryNameSchema,
	ref_base: branchNameSchema,
	setup: z.array(commandSchema),
	regression: z.record(keySchema, commandSchema),
});

const llmBindingSchema = z.strictObject({
	name: keySchema,
	model: modelSchema,
});

type Named = { name: string };

const listOnce = <Binding extends Named>(schema: z.ZodType<Binding>) =>
	z.array(schema).superRefine((bindingList, context) => {
		const nameList = bindingList.map(({ name }) => name);
		const index = nameList.findIndex(
			(name, position) => nameList.indexOf(name) !== position,
		);
		if (index === -1) return;
		context.addIssue({
			code: "custom",
			path: [index, "name"],
			message: "The list has this name twice.",
		});
	});

export const bindingSchema = z.strictObject({
	repository: listOnce(repositoryBindingSchema),
	llm: listOnce(llmBindingSchema),
});
