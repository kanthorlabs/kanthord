import { z } from "zod";

const refusedInBranch =
	// allow-regex: the characters, the ends and the parts that a branch name cannot have
	/[\p{Cc} ~^:?*[\\]|\.\.|@\{|^-|\.$|(?:^|\/)(?:\.|\/|$)|\.lock(?:\/|$)/u;

const isBranchName = (text: string) => !refusedInBranch.test(text);

export const branchNameSchema = z.string().refine(isBranchName);
