import { type ChildProcess, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { access, lstat, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buffer } from "node:stream/consumers";

type Contract = { path: string; mark: string };

const root = resolve(import.meta.dirname, "../../../..");
const contractFolder = "docs/reference/";
const planFolder = join(root, ".agents/plan");
const heading = "## Contracts";
const script = "node .agents/skills/planning-story/scripts/contracts.ts";

const fail = (reason: string, exitCode: number): never => {
	console.error(reason);
	process.exit(exitCode);
};

const readStatus = (child: ChildProcess) =>
	new Promise<number | null>((done) => {
		child.on("error", () => done(null));
		child.on("close", done);
	});

const git = async (argumentList: string[]) => {
	const child = spawn("git", argumentList, {
		cwd: root,
		stdio: ["ignore", "pipe", "pipe"],
	});
	const [stdout, stderr, status] = await Promise.all([
		buffer(child.stdout),
		buffer(child.stderr),
		readStatus(child),
	]);
	return { status, stdout, stderr };
};

const readGit = async (argumentList: string[]) => {
	const ran = await git(argumentList);
	if (ran.status !== 0) {
		fail(`Not checked: git ${argumentList[0]} failed.\n${ran.stderr}`, 1);
	}
	return ran.stdout;
};

const readPathList = async (argumentList: string[]) => {
	const output = await readGit([...argumentList, "-z", "--", contractFolder]);
	return output
		.toString("utf8")
		.split("\0")
		.filter((path) => path !== "");
};

const findBase = async () => {
	const verified = await git([
		"rev-parse",
		"--verify",
		"--quiet",
		"origin/main",
	]);
	if (verified.status !== 0) {
		fail("Not checked: origin/main does not exist. Run: git fetch origin", 1);
	}
	const found = await git(["merge-base", "HEAD", "origin/main"]);
	if (found.status !== 0) {
		fail("Not checked: HEAD and origin/main have no merge base.", 1);
	}
	return found.stdout.toString("utf8").trim();
};

const hasPath = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

const readEntry = (path: string) =>
	lstat(path).catch((error: NodeJS.ErrnoException) => {
		if (error.code === "ENOENT") return undefined;
		throw error;
	});

const listFile = async (path: string) => {
	const entry = await readEntry(join(root, path));
	return entry?.isFile() ? [path] : [];
};

const hash = (text: Buffer) =>
	`\`${createHash("sha256").update(text).digest("hex")}\``;

const readContractList = async (): Promise<Contract[]> => {
	const base = await findBase();
	const baseList = await readPathList(["ls-tree", "-r", "--name-only", base]);
	const listedList = await readPathList([
		...["ls-files", "--cached", "--others"],
		"--exclude-standard",
	]);
	const foundList = await Array.fromAsync(listedList, listFile);
	const workList = foundList.flat();
	const changedList = await Array.fromAsync(
		baseList,
		async (path): Promise<Contract[]> => {
			if (!workList.includes(path)) return [{ path, mark: "deleted" }];
			const text = await readFile(join(root, path));
			if (text.equals(await readGit(["show", `${base}:${path}`]))) return [];
			return [{ path, mark: hash(text) }];
		},
	);
	const addedList = await Array.fromAsync(
		workList.filter((path) => !baseList.includes(path)),
		async (path) => ({
			path,
			mark: hash(await readFile(join(root, path))),
		}),
	);
	return [...changedList.flat(), ...addedList].sort((one, other) =>
		one.path < other.path ? -1 : 1,
	);
};

const writeLine = (contract: Contract) =>
	`- \`${contract.path}\`: ${contract.mark}`;

const findEnd = (lineList: string[], first: number) => {
	const length = lineList
		.slice(first + 1)
		.findIndex((line) => line.startsWith("## "));
	return length < 0 ? lineList.length : first + 1 + length;
};

const findPlace = (lineList: string[]) => {
	const first = lineList.indexOf(heading);
	if (first >= 0) return { first, end: findEnd(lineList, first) };
	const story = lineList.indexOf("## Stories");
	const at = story < 0 ? lineList.length : story;
	return { first: at, end: at };
};

const trimBlank = (lineList: string[]) => {
	const first = lineList.findIndex((line) => line.trim() !== "");
	const last = lineList.findLastIndex((line) => line.trim() !== "");
	return first < 0 ? [] : lineList.slice(first, last + 1);
};

const linePrefix = "- `";

const readPath = (line: string) =>
	line.slice(linePrefix.length, line.indexOf("`", linePrefix.length));

const settle = async (planFile: string | undefined, pathList: string[]) => {
	if (planFile === undefined || !(await hasPath(planFile))) {
		return fail(`Not settled: there is no plan file ${planFile}.`, 2);
	}
	const contractList = await readContractList();
	const changedList = contractList.map((contract) => contract.path);
	const unknownList = pathList.filter((path) => !changedList.includes(path));
	if (pathList.length === 0 || unknownList.length > 0) {
		return fail(
			`Not settled: name each contract that the owner said yes to, and only those. Not a changed contract: ${unknownList.join(", ") || "none"}. Changed: ${changedList.join(", ") || "none"}.`,
			2,
		);
	}
	const plan = await readFile(planFile, "utf8");
	const lineList = plan.split("\n");
	const place = findPlace(lineList);
	const keptList = lineList
		.slice(place.first + 1, place.end)
		.filter(
			(line) =>
				line.startsWith(linePrefix) && !pathList.includes(readPath(line)),
		);
	const settledList = contractList
		.filter((contract) => pathList.includes(contract.path))
		.map(writeLine);
	const part = [heading, "", ...[...keptList, ...settledList].sort()];
	const blockList = [
		trimBlank(lineList.slice(0, place.first)),
		part,
		trimBlank(lineList.slice(place.end)),
	].filter((block) => block.length > 0);
	const text = blockList.map((block) => block.join("\n")).join("\n\n");
	await writeFile(planFile, `${text}\n`);
	console.log(part.join("\n"));
};

const readSettledList = async (file: string) => {
	const plan = await readFile(join(planFolder, file), "utf8");
	const lineList = plan.split("\n");
	const first = lineList.indexOf(heading);
	return first < 0 ? [] : lineList.slice(first + 1, findEnd(lineList, first));
};

const check = async () => {
	const nameList = await readdir(planFolder);
	const settledList = await Array.fromAsync(
		nameList.filter((file) => file.endsWith(".md")),
		readSettledList,
	);
	const settledSet = new Set(settledList.flat());
	const contractList = await readContractList();
	const openList = contractList.filter(
		(contract) => !settledSet.has(writeLine(contract)),
	);
	for (const contract of contractList) {
		const state = openList.includes(contract) ? "open" : "settled";
		console.log(`${contract.path}: ${state}`);
	}
	console.log(
		`Compared with origin/main: ${contractList.length} changed, ${openList.length} open.`,
	);
	if (openList.length === 0) return;
	console.error(
		`Open: ${openList.length} of ${contractList.length}. No plan lists an open contract with the text that it has now. Show it whole to the owner, and only after the yes to that contract run: ${script} settle <plan file> <contract>`,
	);
	process.exitCode = 1;
};

const [command, ...restList] = process.argv.slice(2);

const run = () => {
	if (command === "settle") return settle(restList[0], restList.slice(1));
	if (command === "check" && restList.length === 0) return check();
	return fail(
		`Usage: ${script} settle <plan file> <contract>...\n       ${script} check`,
		2,
	);
};

await run();
