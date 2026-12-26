import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const [name, summary] = process.argv.slice(2);
const sh = (program, args, options = {}) =>
	execFileSync(program, args, { encoding: "utf8", ...options }).trim();
const end = JSON.parse(
	readFileSync(`.dev/run/${name}.log`, "utf8").trim().split("\n").at(-1),
);
const projectRoot = join(homedir(), ".local/share/kanthord/project");
const project = join(projectRoot, readdirSync(projectRoot)[0]);
const taskRoot = join(project, "task");
const id = readdirSync(taskRoot).find((entry) =>
	readFileSync(join(taskRoot, entry, "record.md"), "utf8").includes(
		`\nname: ${name}\n`,
	),
);
const stateFile = join(taskRoot, id, "state.json");
const state = JSON.parse(readFileSync(stateFile, "utf8"));
if (state.status !== "reviewing")
	throw new Error(`the task is ${state.status}`);
const executionFile = join(
	taskRoot,
	id,
	"execution",
	state.execution_id,
	"state.json",
);
const execution = JSON.parse(readFileSync(executionFile, "utf8"));
const uri = execution.outcome.uri;
const env = {
	...process.env,
	GH_TOKEN: sh("gh", ["auth", "token", "--user", "kanthorlabs"]),
};
const view = (fields, query) =>
	sh("gh", ["pr", "view", uri, "--json", fields, "-q", query], { env });
const head = view("headRefOid", ".headRefOid");
const published = sh("git", ["-C", end.clone, "rev-parse", `${head}^{tree}`]);
if (published !== end.tree)
	throw new Error(
		`the pull request has tree ${published}, verified is ${end.tree}`,
	);
const rollup = JSON.parse(view("statusCheckRollup", ".statusCheckRollup"));
const bad = rollup.filter(
	(check) => !["SUCCESS", "SKIPPED", "NEUTRAL"].includes(check.conclusion),
);
let hasWorkflow = true;
try {
	sh(
		"git",
		[
			"-C",
			end.clone,
			"cat-file",
			"-e",
			`${end.tree}:.github/workflows/check.yml`,
		],
		{ stdio: ["ignore", "pipe", "pipe"] },
	);
} catch {
	hasWorkflow = false;
}
const passed = rollup.some(
	(check) => check.name === "check" && check.conclusion === "SUCCESS",
);
if (hasWorkflow && !passed)
	throw new Error(
		`the job check has not passed: ${rollup.map((check) => `${check.name} ${check.conclusion || check.status}`)}`,
	);
if (bad.length > 0)
	throw new Error(
		`checks did not pass: ${bad.map((check) => `${check.name} ${check.conclusion || check.status}`)}`,
	);
if (view("state", ".state") === "OPEN") {
	sh(
		"gh",
		[
			"pr",
			"merge",
			uri,
			"--squash",
			"--delete-branch",
			"--match-head-commit",
			head,
			"--subject",
			view("title", ".title"),
			"--body",
			`${summary}\n\n${id}`,
		],
		{ env },
	);
}
const merged = view("mergeCommit", ".mergeCommit.oid");
const write = (file, change) => {
	const next = {
		...JSON.parse(readFileSync(file, "utf8")),
		...change,
		updated_at: Date.now(),
	};
	writeFileSync(`${file}.tmp`, `${JSON.stringify(next, null, 2)}\n`);
	renameSync(`${file}.tmp`, file);
};
write(executionFile, { outcome: { ...execution.outcome, commit: merged } });
write(stateFile, { status: "completed" });
const worktree = join(homedir(), ".local/state/kanthord/macbook/worktree", id);
try {
	sh("git", ["-C", end.clone, "worktree", "remove", "--force", worktree]);
} catch (error) {
	console.log(`worktree: ${String(error).split("\n")[0]}`);
}
try {
	sh(
		"git",
		["-C", end.clone, "push", "--quiet", "origin", `:refs/heads/${end.branch}`],
		{ stdio: ["ignore", "pipe", "pipe"] },
	);
} catch {}
sh("git", ["pull", "--quiet", "--ff-only", "origin", "main"]);
console.log(
	JSON.stringify({
		uri,
		merged,
		checks: rollup.length,
		main: sh("git", ["log", "--oneline", "-1"]),
	}),
);
