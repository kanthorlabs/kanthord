import { z } from "zod";
import { runProgram } from "./process/run.ts";

const folderSchema = z.string().min(1);

const branchSchema = z.string().min(1);

export const removeBranch = async (folder: string, branch: string) => {
	const checkedFolder = z.parse(folderSchema, folder);
	const checkedBranch = z.parse(branchSchema, branch);
	return runProgram("git", [
		"--git-dir",
		checkedFolder,
		"update-ref",
		"-d",
		`refs/heads/${checkedBranch}`,
	]);
};
