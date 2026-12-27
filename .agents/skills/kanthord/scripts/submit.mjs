import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const [projectName, name, bodyFile] = process.argv.slice(2);
if (!projectName || !name || !bodyFile)
	throw new Error("use submit.mjs <project> <task> <body file>");
const sh = (program, args, options = {}) =>
	execFileSync(program, args, { encoding: "utf8", ...options }).trim();
const end = JSON.parse(
	readFileSync(`.dev/run/${name}.log`, "utf8").trim().split("\n").at(-1),
);
if (end.step !== "end" || end.status !== "verified")
	throw new Error("the last run is not verified");
const projectRoot = join(homedir(), ".local/share/kanthord/project");
const hasName = (folder, wanted) =>
	readFileSync(join(folder, "record.md"), "utf8").includes(
		`\nname: ${wanted}\n`,
	);
const projectId = readdirSync(projectRoot).find((entry) =>
	hasName(join(projectRoot, entry), projectName),
);
if (!projectId) throw new Error(`no project ${projectName}`);
const taskRoot = join(projectRoot, projectId, "task");
const id = readdirSync(taskRoot).find((entry) =>
	hasName(join(taskRoot, entry), name),
);
if (!id) throw new Error(`no task ${name} in the project ${projectName}`);
const record = readFileSync(join(taskRoot, id, "record.md"), "utf8");
const type = /^ {2}type: (.+)$/m.exec(record)[1];
const title = /^# (.+)$/m.exec(record)[1];
const template = /^template_title: "(.+)"$/m.exec(
	readFileSync(
		join(
			homedir(),
			".local/share/kanthord/repository/kanthorlabs/kanthord/record.md",
		),
		"utf8",
	),
)[1];
const subject = template
	.replaceAll("{type}", type)
	.replaceAll("{title}", title);
const stateFile = join(taskRoot, id, "state.json");
const state = JSON.parse(readFileSync(stateFile, "utf8"));
if (state.status !== "executing")
	throw new Error(`the task is ${state.status}`);
const git = (...args) => sh("git", ["-C", end.clone, ...args]);
let parent = end.base;
try {
	parent = git(
		"rev-parse",
		"--verify",
		"--quiet",
		`refs/remotes/origin/${end.branch}`,
	);
} catch {}
const commit = git(
	"commit-tree",
	end.tree,
	"-p",
	parent,
	"-m",
	subject,
	"-m",
	id,
);
git("push", "--quiet", "origin", `${commit}:refs/heads/${end.branch}`);
const token = sh("gh", ["auth", "token", "--user", "kanthorlabs"]);
const env = { ...process.env, GH_TOKEN: token };
let uri;
if (parent === end.base) {
	uri = sh(
		"gh",
		[
			"pr",
			"create",
			"-R",
			"kanthorlabs/kanthord",
			"--base",
			"main",
			"--head",
			end.branch,
			"--title",
			subject,
			"--body-file",
			bodyFile,
		],
		{ env },
	);
} else {
	uri = sh(
		"gh",
		[
			"pr",
			"view",
			end.branch,
			"-R",
			"kanthorlabs/kanthord",
			"--json",
			"url",
			"-q",
			".url",
		],
		{ env },
	);
	sh("gh", ["pr", "edit", uri, "--body-file", bodyFile], { env });
}
const write = (file, change) => {
	const next = {
		...JSON.parse(readFileSync(file, "utf8")),
		...change,
		updated_at: Date.now(),
	};
	writeFileSync(`${file}.tmp`, `${JSON.stringify(next, null, 2)}\n`);
	renameSync(`${file}.tmp`, file);
};
write(join(taskRoot, id, "execution", state.execution_id, "state.json"), {
	outcome: { kind: "pr", uri, commit: null },
});
write(stateFile, { status: "reviewing" });
console.log(JSON.stringify({ uri, commit, subject, task: id }));
