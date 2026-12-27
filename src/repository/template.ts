import { z } from "zod";
import { branchNameSchema } from "./branch.ts";

const placeholderForm =
	// allow-regex: a placeholder is a text without braces between { and }
	/\{[^{}]*\}/g;

const joinedPair =
	// allow-regex: finds {project} and {task} with only characters of a key between them
	/\{project\}(?:[a-z0-9-]|\{type\}|\{project\})*\{task\}|\{task\}(?:[a-z0-9-]|\{type\}|\{task\})*\{project\}/;

const refusedCharacter =
	// allow-regex: a template has no control character and no line end
	/[\p{Cc}\p{Zl}\p{Zp}]/u;

const branchPlaceholderList = ["{type}", "{project}", "{task}"];

const titlePlaceholderList = [...branchPlaceholderList, "{title}"];

const isTemplate = (template: string, allowedList: string[]) =>
	!refusedCharacter.test(template) &&
	[...template.matchAll(placeholderForm)].every(([placeholder]) =>
		allowedList.includes(placeholder),
	);

const isBranchTemplate = (template: string) =>
	isTemplate(template, branchPlaceholderList) &&
	template.includes("{project}") &&
	template.includes("{task}") &&
	!joinedPair.test(template) &&
	branchNameSchema.safeParse(template.replaceAll(placeholderForm, "x")).success;

const isTitleTemplate = (template: string) =>
	isTemplate(template, titlePlaceholderList);

export const branchTemplateSchema = z.string().refine(isBranchTemplate);

export const titleTemplateSchema = z.string().refine(isTitleTemplate);
