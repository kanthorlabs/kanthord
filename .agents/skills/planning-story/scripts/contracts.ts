import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	lstatSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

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

const git = (argumentList: string[]) =>
	spawnSync("git", argumentList, { cwd: root, maxBuffer: 2 ** 30 });

const readGit = (argumentList: string[]) => {
	const ran = git(argumentList);
	if (ran.status !== 0) {
		fail(`Not checked: git ${argumentList[0]} failed.\n${ran.stderr}`, 1);
	}
	return ran.stdout;
};

const readPathList = (argumentList: string[]) =>
	readGit([...argumentList, "-z", "--", contractFolder])
		.toString("utf8")
		.split("\0")
		.filter((path) => path !== "");

const findBase = () => {
	if (git(["rev-parse", "--verify", "--quiet", "origin/main"]).status !== 0) {
		fail("Not checked: origin/main does not exist. Run: git fetch origin", 1);
	}
	const found = git(["merge-base", "HEAD", "origin/main"]);
	if (found.status !== 0) {
		fail("Not checked: HEAD and origin/main have no merge base.", 1);
	}
	return found.stdout.toString("utf8").trim();
};

const isFile = (path: string) =>
	lstatSync(join(root, path), { throwIfNoEntry: false })?.isFile() === true;

const hash = (text: Buffer) =>
	`\`${createHash("sha256").update(text).digest("hex")}\``;

const readContractList = (): Contract[] => {
	const base = findBase();
	const baseList = readPathList(["ls-tree", "-r", "--name-only", base]);
	const workList = readPathList([
		...["ls-files", "--cached", "--others"],
		"--exclude-standard",
	]).filter(isFile);
	const changedList = baseList.flatMap((path): Contract[] => {
		if (!workList.includes(path)) return [{ path, mark: "deleted" }];
		const text = readFileSync(join(root, path));
		if (text.equals(readGit(["show", `${base}:${path}`]))) return [];
		return [{ path, mark: hash(text) }];
	});
	const addedList = workList
		.filter((path) => !baseList.includes(path))
		.map((path) => ({ path, mark: hash(readFileSync(join(root, path))) }));
	return [...changedList, ...addedList].sort((one, other) =>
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

const settle = (planFile: string | undefined, pathList: string[]) => {
	if (planFile === undefined || !existsSync(planFile)) {
		return fail(`Not settled: there is no plan file ${planFile}.`, 2);
	}
	const contractList = readContractList();
	const changedList = contractList.map((contract) => contract.path);
	const unknownList = pathList.filter((path) => !changedList.includes(path));
	if (pathList.length === 0 || unknownList.length > 0) {
		return fail(
			`Not settled: name each contract that the owner said yes to, and only those. Not a changed contract: ${unknownList.join(", ") || "none"}. Changed: ${changedList.join(", ") || "none"}.`,
			2,
		);
	}
	const lineList = readFileSync(planFile, "utf8").split("\n");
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
	writeFileSync(planFile, `${text}\n`);
	console.log(part.join("\n"));
};

const readSettledList = (file: string) => {
	const lineList = readFileSync(join(planFolder, file), "utf8").split("\n");
	const first = lineList.indexOf(heading);
	return first < 0 ? [] : lineList.slice(first + 1, findEnd(lineList, first));
};

const check = () => {
	const settledSet = new Set(
		readdirSync(planFolder)
			.filter((file) => file.endsWith(".md"))
			.flatMap(readSettledList),
	);
	const contractList = readContractList();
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

run();
