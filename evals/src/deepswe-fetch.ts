import { mkdir, rm, stat } from "node:fs/promises";
import { z } from "zod";
import { DeepsweError, DeepsweErrorCode } from "./contract.ts";
import { DEEPSWE_ADDRESS, DeepsweOption, fetchDirectoryOf } from "./deepswe.ts";
import { GitProtocol, git, runGit } from "./git.ts";
import { lastLineOf } from "./program.ts";

const httpsPrefix = "https://";
const filePrefix = "file://";

export const FetchOption = DeepsweOption.extend({
	address: z
		.string()
		.refine(
			(text) => text.startsWith(httpsPrefix) || text.startsWith(filePrefix),
		)
		.default(DEEPSWE_ADDRESS),
});
export type FetchOption = z.infer<typeof FetchOption>;

const changed = (directory: string, reason: string): DeepsweError =>
	new DeepsweError(DeepsweErrorCode.directoryChanged, {
		detail: { directory, reason },
	});

const isPresent = async (path: string): Promise<boolean> => {
	try {
		await stat(path);
		return true;
	} catch {
		return false;
	}
};

const requireUnchanged = async (
	directory: string,
	commit: string,
): Promise<void> => {
	const head = await runGit(["-C", directory, "rev-parse", "HEAD"]);
	if (head.status !== 0 || head.stdout.trim() !== commit) {
		throw changed(directory, "head");
	}
	const status = await runGit([
		"-C",
		directory,
		"status",
		"--porcelain",
		"--untracked-files=all",
	]);
	if (status.status !== 0 || status.stdout !== "") {
		throw changed(directory, "change");
	}
};

const fetchInto = async (
	directory: string,
	option: FetchOption,
): Promise<void> => {
	const protocol = option.address.startsWith(httpsPrefix)
		? GitProtocol.https
		: GitProtocol.file;
	await mkdir(directory, { recursive: true });
	await git(["init", "--quiet", "--initial-branch=main", directory]);
	const fetched = await runGit(
		[
			"-C",
			directory,
			"fetch",
			"--quiet",
			"--depth",
			"1",
			option.address,
			option.commit,
		],
		protocol,
	);
	if (fetched.status !== 0) {
		await rm(directory, { recursive: true, force: true });
		throw new DeepsweError(DeepsweErrorCode.fetchFailed, {
			detail: { reason: lastLineOf(fetched.stderr) },
		});
	}
	await git(["-C", directory, "checkout", "--quiet", "--detach", "FETCH_HEAD"]);
};

export const fetchDeepswe = async (option: FetchOption): Promise<string> => {
	const input = FetchOption.parse(option);
	const directory = fetchDirectoryOf(input);
	if (!(await isPresent(directory))) {
		await fetchInto(directory, input);
	}
	await requireUnchanged(directory, input.commit);
	return directory;
};
