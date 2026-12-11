import { execFileSync, spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

interface Snapshot {
	name: string;
	tree: string;
}

const PushLine = z.tuple([
	z.string().min(1),
	z.string().min(1),
	z.string().min(1),
	z.string().min(1),
]);

const gitTextOf = (argumentList: string[]): string =>
	execFileSync("git", argumentList, { encoding: "utf8" }).trim();

const root = gitTextOf(["rev-parse", "--show-toplevel"]);

const gateEnvironment = Object.fromEntries(
	Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);

const isDeletion = (commit: string): boolean =>
	[...commit].every((character) => character === "0");

const snapshotList: Snapshot[] = readFileSync(0, "utf8")
	.split("\n")
	.filter((line) => line.trim() !== "")
	.map((line) => PushLine.parse(line.trim().split(" ")))
	.filter(([, commit]) => !isDeletion(commit))
	.map(([reference, commit]) => ({
		name: `${reference} at ${gitTextOf(["rev-parse", "--short", commit])}`,
		tree: gitTextOf(["rev-parse", `${commit}^{tree}`]),
	}))
	.filter(
		(snapshot, index, list) =>
			list.findIndex((other) => other.tree === snapshot.tree) === index,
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

const isGreen = (snapshot: Snapshot): boolean => {
	const base = mkdtempSync(join(tmpdir(), "kanthord-push-gate-"));
	try {
		const directory = exportTree(snapshot.tree, base);
		linkDependencyDirectory(directory);
		console.error(`Running the gate on ${snapshot.name}.`);
		return (
			spawnSync("node", ["--run", "check"], {
				cwd: directory,
				env: gateEnvironment,
				stdio: "inherit",
			}).status === 0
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
