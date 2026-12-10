import { execFileSync, spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

interface Snapshot {
	name: string;
	tree: string;
}

const Source = z.union([
	z.strictObject({ staged: z.literal(true) }),
	z.strictObject({ range: z.string().min(1) }),
]);

const source = Source.parse(
	parseArgs({
		options: { staged: { type: "boolean" }, range: { type: "string" } },
	}).values,
);

const gitTextOf = (argumentList: string[]): string =>
	execFileSync("git", argumentList, { encoding: "utf8" }).trim();

const root = gitTextOf(["rev-parse", "--show-toplevel"]);

const gateEnvironment = Object.fromEntries(
	Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);

const gitLineListOf = (argumentList: string[]): string[] =>
	gitTextOf(argumentList)
		.split("\n")
		.filter((line) => line !== "");

const tipListOf = (range: string): string[] =>
	gitLineListOf(["rev-parse", range])
		.filter((revision) => !revision.startsWith("^"))
		.map((revision) => gitTextOf(["rev-parse", "--short", revision]));

const commitListOf = (range: string): string[] => [
	...gitLineListOf([
		"rev-list",
		"--reverse",
		"--no-merges",
		"--abbrev-commit",
		range,
	]),
	...tipListOf(range),
];

const snapshotOf = (commit: string): Snapshot => ({
	name: `commit ${commit}`,
	tree: gitTextOf(["rev-parse", `${commit}^{tree}`]),
});

const snapshotList: Snapshot[] =
	"staged" in source
		? [{ name: "the staged files", tree: gitTextOf(["write-tree"]) }]
		: commitListOf(source.range)
				.map(snapshotOf)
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
	const base = mkdtempSync(join(tmpdir(), "kanthord-commit-gate-"));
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
		`The gate fails on ${failed.name}. Every commit passes the gate: commit a test together with the code that makes it pass.`,
	);
	process.exitCode = 1;
}
