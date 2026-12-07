import { z } from "zod";

const namePattern = "[A-Za-z0-9]([A-Za-z0-9_.-]{0,61}[A-Za-z0-9])?";
const prefixPattern =
	"[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*";

const prefixMaxLength = 253;

const LabelKey = z
	.string()
	.regex(new RegExp(`^(${prefixPattern}/)?${namePattern}$`))
	.refine(
		(key) => !key.includes("/") || key.indexOf("/") <= prefixMaxLength,
		"malformed_pattern",
	);

const LabelValue = z.string().regex(new RegExp(`^(${namePattern})?$`));

export const Label = z.record(LabelKey, LabelValue);
export type Label = z.infer<typeof Label>;

export const Selector = Label;
export type Selector = z.infer<typeof Selector>;

export const matchSelector = (selector: Selector, label: Label): boolean =>
	Object.entries(selector).every(([key, value]) => label[key] === value);
