import { execFileSync, spawnSync } from "node:child_process";
import {
	accessSync,
	constants,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { z } from "zod";
import { type Scope, scopeOf } from "./scope.ts";

interface Snapshot {
	name: string;
	tree: string;
	scope: Scope;
}

interface Step {
	command: string;
	argumentList: string[];
}

interface Link {
	name: string;
	program: string;
}

interface Gate {
	directory: string;
	environment: NodeJS.ProcessEnv;
}

const mainReference = "refs/remotes/origin/main";
const linkedProgramList = ["node", "podman"];
const cacheSwitch = "NODE_DISABLE_COMPILE_CACHE";
const pushPath = process.env.PATH ?? "";
const fullScope: Scope = { name: "full", testFileList: [] };

const PushLine = z.tuple([
	z.string().min(1),
	z.string().min(1),
	z.string().min(1),
	z.string().min(1),
]);

const gitTextOf = (argumentList: string[]): string =>
	execFileSync("git", argumentList, { encoding: "utf8" }).trim();

const root = gitTextOf(["rev-parse", "--show-toplevel"]);

const pushEnvironment = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) => !key.startsWith("GIT_") && key !== cacheSwitch,
	),
);

const isProgram = (path: string): boolean => {
	try {
		accessSync(path, constants.X_OK);
		return statSync(path).isFile();
	} catch {
		return false;
	}
};

const linkListOf = (name: string): Link[] =>
	pushPath
		.split(delimiter)
		.filter((directory) => directory !== "")
		.map((directory) => resolve(directory, name))
		.filter(isProgram)
		.slice(0, 1)
		.map((program) => ({ name, program }));

const linkProgramDirectory = (base: string): string => {
	const directory = join(base, "bin");
	mkdirSync(directory);
	for (const link of linkedProgramList.flatMap(linkListOf)) {
		symlinkSync(link.program, join(directory, link.name));
	}
	return directory;
};

const gateEnvironmentOf = (base: string): NodeJS.ProcessEnv => ({
	...pushEnvironment,
	PATH: [linkProgramDirectory(base), pushPath].join(delimiter),
	NODE_COMPILE_CACHE: join(base, "compile-cache"),
});

const isDeletion = (commit: string): boolean =>
	[...commit].every((character) => character === "0");

const mergeBaseOf = (commit: string): string | undefined => {
	try {
		return execFileSync("git", ["merge-base", mainReference, commit], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		return undefined;
	}
};

const pushScopeOf = (commit: string): Scope => {
	const base = mergeBaseOf(commit);
	if (base === undefined) {
		return fullScope;
	}
	const changedFileList = gitTextOf([
		"diff",
		"--name-only",
		"--no-renames",
		"-z",
		base,
		commit,
	])
		.split("\0")
		.filter((path) => path !== "");
	return scopeOf(changedFileList);
};

const keyOf = (snapshot: Snapshot): string =>
	[snapshot.tree, snapshot.scope.name, ...snapshot.scope.testFileList].join(
		"\0",
	);

const snapshotList: Snapshot[] = readFileSync(0, "utf8")
	.split("\n")
	.filter((line) => line.trim() !== "")
	.map((line) => PushLine.parse(line.trim().split(" ")))
	.filter(([, commit]) => !isDeletion(commit))
	.map(([reference, commit]) => ({
		name: `${reference} at ${gitTextOf(["rev-parse", "--short", commit])}`,
		tree: gitTextOf(["rev-parse", `${commit}^{tree}`]),
		scope: pushScopeOf(commit),
	}))
	.filter(
		(snapshot, index, list) =>
			list.findIndex((other) => keyOf(other) === keyOf(snapshot)) === index,
	);

const exportTree = (tree: string, base: string): string => {
	const directory = join(base, "tree");
	const index = { ...process.env, GIT_INDEX_FILE: join(base, "index") };
	mkdirSync(directory);
	execFileSync("git", ["read-tree", tree], { env: index });
	execFileSync("git", ["checkout-index", "--all", `--prefix=${directory}/`], {
		env: index,
	});
	return directory;
};

const linkDependencyDirectory = (directory: string): void => {
	const placeList = [".", ...readdirSync(directory)].filter(
		(place) =>
			existsSync(join(root, place, "node_modules")) &&
			existsSync(join(directory, place)) &&
			!existsSync(join(directory, place, "node_modules")),
	);
	for (const place of placeList) {
		symlinkSync(
			join(root, place, "node_modules"),
			join(directory, place, "node_modules"),
		);
	}
};

const stepListOf = (scope: Scope, directory: string): Step[] => {
	if (scope.name === "full") {
		return [{ command: "node", argumentList: ["--run", "check"] }];
	}
	if (scope.name === "doc") {
		return [{ command: "node", argumentList: ["--run", "check:doc"] }];
	}
	const testFileList = scope.testFileList.filter((file) =>
		existsSync(join(directory, file)),
	);
	return [
		{ command: "node", argumentList: ["--run", "check:static"] },
		...(testFileList.length === 0
			? []
			: [{ command: "node", argumentList: ["--test", ...testFileList] }]),
	];
};

const isStepGreen = (step: Step, gate: Gate): boolean =>
	spawnSync(step.command, step.argumentList, {
		cwd: gate.directory,
		env: gate.environment,
		stdio: "inherit",
	}).status === 0;

const isGreen = (snapshot: Snapshot): boolean => {
	const base = mkdtempSync(join(tmpdir(), "kanthord-push-gate-"));
	try {
		const directory = exportTree(snapshot.tree, base);
		linkDependencyDirectory(directory);
		const gate = { directory, environment: gateEnvironmentOf(base) };
		console.error(
			`Running the gate on ${snapshot.name} with the ${snapshot.scope.name} scope.`,
		);
		return stepListOf(snapshot.scope, directory).every((step) =>
			isStepGreen(step, gate),
		);
	} finally {
		rmSync(base, { recursive: true, force: true });
	}
};

const failed = snapshotList.find((snapshot) => !isGreen(snapshot));

if (failed !== undefined) {
	console.error(
		`The gate fails on ${failed.name}. The tip of every push passes the gate: commit the fix, then push again.`,
	);
	process.exitCode = 1;
}
