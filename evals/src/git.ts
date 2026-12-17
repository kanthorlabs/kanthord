import { lastLineOf, type Ran, runProgram } from "./program.ts";

const settingList = [
	"-c",
	"protocol.allow=never",
	"-c",
	"protocol.file.allow=always",
];

const gitEnvironment = (): NodeJS.ProcessEnv => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
});

export const runGit = (argumentList: string[]): Promise<Ran> =>
	runProgram("git", [...settingList, ...argumentList], {
		env: gitEnvironment(),
	});

export const git = async (argumentList: string[]): Promise<string> => {
	const ran = await runGit(argumentList);
	if (ran.status !== 0) {
		throw new Error(
			`git ${argumentList.join(" ")} failed: ${lastLineOf(ran.stderr)}`,
		);
	}
	return ran.stdout;
};

export interface AncestorParams {
	commit: string;
	of: string;
}

export const isAncestor = async (
	repository: string,
	params: AncestorParams,
): Promise<boolean> => {
	const ran = await runGit([
		"-C",
		repository,
		"merge-base",
		"--is-ancestor",
		params.commit,
		params.of,
	]);
	return ran.status === 0;
};
