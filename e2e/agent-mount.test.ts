import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { basename, dirname, join } from "node:path";
import { before, describe, test } from "node:test";
import { agent, buildImage, type Run } from "./support/agent.ts";
import {
	containerListOn,
	keepFailedSandbox,
	runArgumentList,
	type Sandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import {
	errorLineOf,
	eventListOf,
	lastTextOf,
	requestListOf,
	toolResultOf,
} from "./support/transcript.ts";

const agentRunLimit = 4;

interface RunInParams {
	env?: NodeJS.ProcessEnv;
	variables?: string[];
}

interface RefusedCase {
	option: string[];
	code: string;
	env?: NodeJS.ProcessEnv;
}

const credentialList = [
	".ssh",
	".gnupg",
	".aws",
	".azure",
	".config/gcloud",
	".config/gh",
	".kube",
	".docker",
	".pi",
];
const helloText = "hello from the agent\n";
const doneStep: Step = { text: "done" };
const realHome = userInfo().homedir;
const podmanHome = process.env.HOME ?? realHome;
const podmanEnv = {
	XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME ?? join(podmanHome, ".config"),
	XDG_DATA_HOME:
		process.env.XDG_DATA_HOME ?? join(podmanHome, ".local", "share"),
};
const madeUpKey = "sk-ant-kanthord-made-up-key-0000";
const madeUpToken = "ghp_kanthordMadeUpToken000000000000000000";

const Code = {
	sourceMissing: "error.container.mount.source_missing",
	sourceNotDirectory: "error.container.mount.source_not_directory",
	rootSource: "error.container.mount.root_source",
	homeSource: "error.container.mount.home_source",
	credentialSource: "error.container.mount.credential_source",
	writableSource: "error.container.mount.writable_source",
	rootTarget: "error.container.mount.root_target",
	overlappingTarget: "error.container.mount.overlapping_target",
	systemAgentTarget: "error.container.mount.system_agent_target",
	envMalformed: "error.container.env.malformed",
	envMissing: "error.container.env.missing",
	envDuplicate: "error.container.env.duplicate",
	envReserved: "error.container.env.reserved",
	promptFailed: "error.agent.prompt.failed",
	credentialMissing: "error.container.credential.missing",
} as const;

const warningCode = "warning.container.credential.shared_directory";

const credentialFileOf = (directory: string): string => {
	mkdirSync(directory, { recursive: true });
	const file = join(directory, "auth.json");
	writeFileSync(
		file,
		JSON.stringify({ anthropic: { type: "api_key", key: madeUpKey } }),
	);
	return file;
};

const homeOf = (sandbox: Sandbox): string => {
	const home = join(sandbox.directory, "home");
	for (const name of credentialList) {
		mkdirSync(join(home, name), { recursive: true });
	}
	return home;
};

const codeOf = (run: Run): string => errorLineOf(run).split(" ")[0] ?? "";

const lineOf = (code: string, detail: Record<string, string>): string =>
	`${code} ${JSON.stringify(detail)}`;

const runIn = (
	sandbox: Sandbox,
	optionList: string[],
	params: RunInParams = {},
): Promise<Run> =>
	agent(
		runArgumentList(sandbox, {
			runOptionList: optionList,
			variables: params.variables,
		}),
		{
			env: { ...podmanEnv, HOME: homeOf(sandbox), ...params.env },
		},
	);

const assertRefused = async (
	sandbox: Sandbox,
	caseList: RefusedCase[],
): Promise<void> => {
	for (const item of caseList) {
		const run = await runIn(sandbox, item.option, { env: item.env });
		const label = `${JSON.stringify(item)}\n${run.stderr}`;
		assert.equal(run.status, 1, label);
		assert.equal(codeOf(run), item.code, label);
		assert.equal(run.stdout, "", label);
	}
	assert.deepEqual(await containerListOn(sandbox), []);
	assert.deepEqual(requestListOf(sandbox), []);
};

const assertAccepted = async (
	sandbox: Sandbox,
	optionListList: string[][],
): Promise<void> => {
	for (const optionList of optionListList) {
		const run = await runIn(sandbox, optionList);
		assert.equal(run.status, 0, `${JSON.stringify(optionList)}\n${run.stderr}`);
		assert.equal(lastTextOf(eventListOf(run.stdout)), "done");
	}
	assert.deepEqual(await containerListOn(sandbox), []);
};

const mount = (source: string, target: string): string[] => [
	"--mount",
	`${source}:${target}`,
];

const linkOf = (link: string, target: string): string => {
	symlinkSync(target, link);
	return link;
};

const directoryOf = (path: string): string => {
	mkdirSync(path, { recursive: true });
	return path;
};

describe("agent mount", { concurrency: agentRunLimit }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: a directory inside the home directory is the working directory, read-write", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "write", input: { path: "hello.txt", content: helloText } },
			doneStep,
		]);
		const project = directoryOf(join(homeOf(sandbox), "project"));
		const run = await runIn(sandbox, ["--directory", project]);
		assert.equal(run.status, 0, run.stderr);
		assert.equal(lastTextOf(eventListOf(run.stdout)), "done");
		assert.equal(readFileSync(join(project, "hello.txt"), "utf8"), helloText);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: the root directory, both home directories and a directory that contains them are refused as a source", async () => {
		await using sandbox = await sandboxOf([]);
		const home = homeOf(sandbox);
		const sourceList = [
			{ source: "/", code: Code.rootSource },
			{ source: home, code: Code.homeSource },
			{ source: realHome, code: Code.homeSource },
			{ source: dirname(home), code: Code.homeSource },
			{ source: dirname(realHome), code: Code.homeSource },
		];
		const caseList = sourceList.flatMap((item) => [
			{ option: mount(item.source, "/data"), code: item.code },
			{ option: mount(item.source, "/data:rw"), code: item.code },
		]);
		await assertRefused(sandbox, [
			...caseList,
			{ option: ["--directory", home], code: Code.homeSource },
		]);
	});

	test("edge case: a path that hides a refused source is refused by its real path", async () => {
		await using sandbox = await sandboxOf([]);
		const home = homeOf(sandbox);
		directoryOf(join(home, "sub"));
		const rootLink = linkOf(join(sandbox.directory, "root-link"), "/");
		const chainLink = linkOf(join(sandbox.directory, "chain-link"), rootLink);
		const upperHome = join(dirname(home), basename(home).toUpperCase());
		const upperSsh = join(home, ".SSH");
		const caseList = [
			{
				option: mount(
					linkOf(join(sandbox.directory, "home-link"), home),
					"/data",
				),
				code: Code.homeSource,
			},
			{ option: mount(chainLink, "/data"), code: Code.rootSource },
			{
				option: mount(join(home, "sub", ".."), "/data"),
				code: Code.homeSource,
			},
			{
				option: mount(`${dirname(home)}//${basename(home)}/`, "/data"),
				code: Code.homeSource,
			},
			{ option: ["--mount", ` ${home}:/data:rw `], code: Code.homeSource },
			{
				option: mount(upperHome, "/data"),
				code: existsSync(upperHome) ? Code.homeSource : Code.sourceMissing,
			},
			{
				option: mount(upperSsh, "/data"),
				code: existsSync(upperSsh) ? Code.credentialSource : Code.sourceMissing,
			},
		];
		await assertRefused(sandbox, caseList);
		const run = await runIn(sandbox, mount(chainLink, "/data"));
		assert.equal(
			errorLineOf(run),
			lineOf(Code.rootSource, {
				option: "mount",
				source: chainLink,
				realPath: realpathSync(chainLink),
			}),
		);
	});

	test("edge case: a credential directory, a directory inside one and a directory that contains one are refused as a source", async () => {
		await using sandbox = await sandboxOf([]);
		const home = homeOf(sandbox);
		const realSsh = join(realHome, ".ssh");
		const sourceList = [
			...credentialList.map((name) => join(home, name)),
			directoryOf(join(home, ".ssh", "keys")),
			join(home, ".config"),
			linkOf(join(sandbox.directory, "ssh-link"), join(home, ".ssh")),
			...(existsSync(realSsh) ? [realSsh] : []),
		];
		await assertRefused(sandbox, [
			...sourceList.map((source) => ({
				option: mount(source, "/data"),
				code: Code.credentialSource,
			})),
			{
				option: ["--directory", join(home, ".aws")],
				code: Code.credentialSource,
			},
		]);
	});

	test("edge case: a path near a refused one is accepted, also the exact file of a credential", async () => {
		await using sandbox = await sandboxOf(
			Array.from({ length: 8 }, () => doneStep),
		);
		const home = homeOf(sandbox);
		const note = join(home, "notes.txt");
		const auth = join(home, ".pi", "agent", "auth.json");
		writeFileSync(note, "note\n");
		mkdirSync(dirname(auth), { recursive: true });
		writeFileSync(auth, "{}\n");
		await assertAccepted(sandbox, [
			mount(note, "/notes.txt"),
			mount(directoryOf(join(home, ".sshx")), "/sshx"),
			mount(directoryOf(join(sandbox.directory, "home2")), "/home2"),
			mount(auth, "/auth.json"),
			mount(auth, "/auth.json:rw"),
			mount(directoryOf(join(home, "pi-login")), "/login:rw"),
			mount(directoryOf(join(sandbox.directory, "config2")), "/config"),
			[
				"--mount",
				` ${directoryOf(join(sandbox.directory, "spaced"))} : /spaced : rw `,
			],
		]);
	});

	test("edge case: the target / , an overlapping target and a system directory of the agent are refused", async () => {
		await using sandbox = await sandboxOf([]);
		const source = sandbox.config;
		const linked = directoryOf(join(sandbox.directory, "linked"));
		symlinkSync("/", join(linked, "link"));
		const overlapList = [
			[...mount(source, "/data"), ...mount(source, "/data")],
			[...mount(source, "/data"), ...mount(source, "/data/")],
			[...mount(source, "/data/sub"), ...mount(source, "/data")],
			[...mount(source, "/data"), ...mount(source, "/data/sub")],
			[...mount(linked, "/data"), ...mount(source, "/data/link/kanthord")],
		];
		const systemList = [
			"/kanthord",
			"/kanthord/agent/src/session.ts",
			"/tmp",
			"/tmp/kanthord-agent-state-x",
			"/usr",
			"/usr/local/bin/node",
			"/bin/sh",
			"/sbin",
			"/lib/x",
			"/lib64",
			"/etc",
			"/etc/passwd",
			"/run",
			"/run/.containerenv",
			"/proc",
			"/proc/self",
			"/dev",
			"/dev/shm",
			"/sys",
			"/sys/fs/cgroup",
			"/var/run/x",
			"/var/lock",
			"/var/run/../kanthord",
			"/work",
			"/work/",
			"/work/inner",
			"/session",
			"/session/x",
			"/repository",
			"/repository/objects",
			"/output",
			"/output/output.md",
		];
		await assertRefused(sandbox, [
			{ option: mount(source, "/"), code: Code.rootTarget },
			{ option: mount(source, "//"), code: Code.rootTarget },
			...overlapList.map((option) => ({
				option,
				code: Code.overlappingTarget,
			})),
			...systemList.map((target) => ({
				option: mount(source, target),
				code: Code.systemAgentTarget,
			})),
		]);
		const target = "/var/run/../kanthord";
		const run = await runIn(sandbox, mount(source, target));
		assert.equal(
			errorLineOf(run),
			lineOf(Code.systemAgentTarget, { option: "mount", target }),
		);
	});

	test("edge case: a call that breaks two rules gets the code of the first broken mount, by the order of the rules, and a mount is checked before a variable", async () => {
		await using sandbox = await sandboxOf([]);
		const source = sandbox.config;
		await assertRefused(sandbox, [
			{ option: mount("/", "/"), code: Code.rootTarget },
			{
				option: [...mount(source, "/a"), ...mount("/", "/b")],
				code: Code.rootSource,
			},
			{
				option: [
					...mount(source, "/a"),
					...mount(source, "/a"),
					...mount("/", "/b"),
				],
				code: Code.overlappingTarget,
			},
			{
				option: [...mount(source, "/kanthord"), "--env", "PATH"],
				code: Code.systemAgentTarget,
			},
			{
				option: [...mount(source, "/kanthord"), "--env", "1A"],
				code: Code.systemAgentTarget,
			},
		]);
	});

	test("edge case: a credential from a variable reaches the model provider only when --env names it", async () => {
		await using sandbox = await sandboxOf([doneStep]);
		const env = { ANTHROPIC_API_KEY: madeUpKey };
		const unnamed = await runIn(sandbox, [], { env, variables: [] });
		assert.equal(unnamed.status, 1, unnamed.stderr);
		assert.equal(codeOf(unnamed), Code.promptFailed);
		assert.deepEqual(requestListOf(sandbox), []);
		const named = await runIn(sandbox, [], {
			env,
			variables: [" ANTHROPIC_API_KEY "],
		});
		assert.equal(named.status, 0, named.stderr);
		assert.equal(lastTextOf(eventListOf(named.stdout)), "done");
		assert.equal(requestListOf(sandbox).length, 1);
		for (const run of [unnamed, named]) {
			assert.equal(`${run.stdout}${run.stderr}`.includes(madeUpKey), false);
		}
	});

	test("edge case: the credential file of --credential reaches the model provider with no variable, on a read-write mount at /credential that no --mount reaches, and a directory with a second entry warns once", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "bash", input: { command: "touch /credential/written" } },
			doneStep,
			doneStep,
		]);
		const inside = credentialFileOf(join(homeOf(sandbox), ".pi", "agent"));
		const missing = join(sandbox.directory, "credential-empty", "auth.json");
		mkdirSync(dirname(missing));
		await assertRefused(sandbox, [
			{
				option: mount(sandbox.config, "/credential"),
				code: Code.systemAgentTarget,
			},
			{ option: ["--credential", missing], code: Code.credentialMissing },
			{ option: ["--credential", inside], code: Code.credentialSource },
		]);
		const own = join(sandbox.directory, "credential-own");
		const run = await runIn(sandbox, ["--credential", credentialFileOf(own)], {
			variables: [],
		});
		assert.equal(run.status, 0, run.stderr);
		assert.equal(run.stderr.includes(warningCode), false, run.stderr);
		assert.equal(existsSync(join(own, "written")), true);
		assert.equal(requestListOf(sandbox).length, 2);
		assert.equal(`${run.stdout}${run.stderr}`.includes(madeUpKey), false);
		const shared = join(sandbox.directory, "credential-shared");
		const sharedFile = credentialFileOf(shared);
		writeFileSync(join(shared, "settings.json"), "{}");
		const warned = await runIn(sandbox, ["--credential", sharedFile], {
			variables: [],
		});
		assert.equal(warned.status, 0, warned.stderr);
		assert.equal(
			warned.stderr.split("\n")[0],
			`${warningCode} ${JSON.stringify({ source: shared, entry: "settings.json", count: 1 })}`,
		);
		assert.equal(warned.stderr.split(warningCode).length, 2);
	});

	test("edge case: a variable that is not set, malformed, repeated or reserved is refused, no error line holds the text of a malformed or missing name, and a variable that --env does not name stays out", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "bash", input: { command: "env" } },
			doneStep,
		]);
		const env = {
			KANTHORD_SET: "set",
			TMPDIR: tmpdir(),
			NODE_OPTIONS: "",
			PI_CODING_AGENT_DIR: "/tmp/pi",
			LD_PRELOAD: "",
			BASH_ENV: "",
			YARN_VERSION: "1",
		};
		const reservedList = [
			"PATH",
			"HOME",
			"TMPDIR",
			"NODE_OPTIONS",
			"PI_CODING_AGENT_DIR",
			"LD_PRELOAD",
			"BASH_ENV",
			"YARN_VERSION",
		];
		await assertRefused(sandbox, [
			{ option: ["--env", "KANTHORD_UNSET"], code: Code.envMissing, env },
			{ option: ["--env", "1A"], code: Code.envMalformed, env },
			{ option: ["--env", "A=B"], code: Code.envMalformed, env },
			{ option: ["--env", "A*"], code: Code.envMalformed, env },
			{ option: ["--env", ""], code: Code.envMalformed, env },
			{
				option: ["--env", "KANTHORD_SET", "--env", "KANTHORD_SET"],
				code: Code.envDuplicate,
				env,
			},
			...reservedList.map((name) => ({
				option: ["--env", name],
				code: Code.envReserved,
				env,
			})),
		]);
		const valueList = [
			{ value: madeUpKey, code: Code.envMalformed },
			{ value: `ANTHROPIC_API_KEY=${madeUpKey}`, code: Code.envMalformed },
			{ value: madeUpToken, code: Code.envMissing },
		];
		for (const item of valueList) {
			const refused = await runIn(
				sandbox,
				["--env", "KANTHORD_SET", "--env", item.value],
				{ env },
			);
			assert.equal(refused.status, 1, refused.stderr);
			assert.equal(
				refused.stderr.trim(),
				`${item.code} {"option":"env","position":2}`,
			);
			assert.equal(
				`${refused.stdout}${refused.stderr}`.includes(madeUpKey),
				false,
			);
			assert.equal(refused.stderr.includes(madeUpToken), false);
		}
		const run = await runIn(
			sandbox,
			["--env", "KANTHORD_NAMED", "--env", "_KANTHORD_EMPTY"],
			{
				env: {
					KANTHORD_NAMED: "named-value",
					_KANTHORD_EMPTY: "",
					KANTHORD_UNNAMED: "unnamed-value",
				},
			},
		);
		assert.equal(run.status, 0, run.stderr);
		const output = JSON.stringify(
			toolResultOf(requestListOf(sandbox)[1], "toolu_1"),
		);
		assert.match(output, /KANTHORD_NAMED=named-value/);
		assert.match(output, /_KANTHORD_EMPTY=/);
		assert.doesNotMatch(output, /KANTHORD_UNNAMED/);
	});

	test("edge case: a read-only source that a read-write mount reaches is refused, and a read-write source inside a read-only one is accepted", async () => {
		await using sandbox = await sandboxOf([doneStep]);
		const inside = directoryOf(join(sandbox.work, "data"));
		await assertRefused(sandbox, [
			{ option: mount(inside, "/data"), code: Code.writableSource },
			{ option: mount(inside, "/data:ro"), code: Code.writableSource },
			{
				option: [
					...mount(sandbox.config, "/a"),
					...mount(sandbox.config, "/b:rw"),
				],
				code: Code.writableSource,
			},
		]);
		const shared = directoryOf(join(sandbox.directory, "shared", "out"));
		await assertAccepted(sandbox, [
			[...mount(dirname(shared), "/shared"), ...mount(shared, "/out:rw")],
		]);
	});

	test("edge case: a file as the working directory or the session directory is refused, and a link to a directory is accepted", async () => {
		await using sandbox = await sandboxOf([doneStep]);
		const file = join(sandbox.directory, "file.txt");
		writeFileSync(file, "file\n");
		await assertRefused(sandbox, [
			{ option: ["--directory", file], code: Code.sourceNotDirectory },
			{ option: ["--session", file], code: Code.sourceNotDirectory },
		]);
		await assertAccepted(sandbox, [
			[
				"--directory",
				linkOf(join(sandbox.directory, "work-link"), sandbox.work),
				"--session",
				linkOf(join(sandbox.directory, "session-link"), sandbox.session),
			],
		]);
	});

	test("edge case: a path with a colon, a comma or a quote is mounted as it is", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "write", input: { path: "hello.txt", content: helloText } },
			{ tool: "read", input: { path: "/data/x.txt" } },
			doneStep,
		]);
		const work = directoryOf(join(sandbox.directory, "a:b"));
		const source = directoryOf(join(sandbox.directory, 'c,d"e'));
		writeFileSync(join(source, "x.txt"), "kanthord-source-text\n");
		const run = await runIn(sandbox, [
			"--directory",
			work,
			...mount(source, "/data"),
		]);
		assert.equal(run.status, 0, run.stderr);
		assert.equal(readFileSync(join(work, "hello.txt"), "utf8"), helloText);
		const result = toolResultOf(requestListOf(sandbox)[2], "toolu_2");
		assert.match(JSON.stringify(result), /kanthord-source-text/);
	});
});
