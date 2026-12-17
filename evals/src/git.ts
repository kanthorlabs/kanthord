import { lastLineOf, type Ran, runProgram } from "./program.ts";

export const GitProtocol = {
	file: "file",
	https: "https",
} as const;
export type GitProtocol = (typeof GitProtocol)[keyof typeof GitProtocol];

const settingListOf = (protocol: GitProtocol): string[] => [
	"-c",
	"protocol.allow=never",
	"-c",
	`protocol.${protocol}.allow=always`,
	"-c",
	"credential.helper=",
];

const gitEnvironment = (): NodeJS.ProcessEnv => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
});

export const runGit = (
	argumentList: string[],
	protocol: GitProtocol = GitProtocol.file,
): Promise<Ran> =>
	runProgram("git", [...settingListOf(protocol), ...argumentList], {
		env: gitEnvironment(),
	});

export const git = async (
	argumentList: string[],
	protocol: GitProtocol = GitProtocol.file,
): Promise<string> => {
	const ran = await runGit(argumentList, protocol);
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
