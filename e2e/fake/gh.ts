import {
	appendFileSync,
	copyFileSync,
	cpSync,
	existsSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

interface FakePr {
	repository: string;
	head: string;
	link: string;
}

const argumentList = process.argv.slice(2);
const command = argumentList.slice(0, 2).join(" ");
const stdinFile = 0;
const repositoryPartCountList = [2, 3];
const createCommand = "pr create";
const releaseWaitStep = 100;

const optionOf = (option: string): string => {
	const joined = argumentList.find((item) => item.startsWith(`${option}=`));
	if (joined !== undefined) {
		return joined.slice(option.length + 1);
	}
	return argumentList[argumentList.indexOf(option) + 1] ?? "";
};

const refuse = (): number => {
	console.error(`gh: ${command} is refused`);
	return 1;
};

const listRun = (): number => {
	console.log(process.env.FAKE_GH_RUN ?? "[]");
	return 0;
};

const downloadRun = (): number => {
	const state = process.env.FAKE_GH_STATE ?? "";
	if (state === "") {
		return refuse();
	}
	cpSync(state, optionOf("--dir"), { recursive: true });
	return 0;
};

const listIssue = (): number => {
	console.log(process.env.FAKE_GH_OPEN ?? "[]");
	return 0;
};

const createIssue = (): number => {
	copyFileSync(optionOf("--body-file"), process.env.FAKE_GH_BODY ?? "");
	console.log("https://github.com/kanthorlabs/kanthord/issues/7");
	return 0;
};

const askApi = (): number =>
	process.env.FAKE_GH_ASSIGNABLE === "no" ? refuse() : 0;

const accept = (): number => 0;

const isRepository = (text: string): boolean => {
	const partList = text.split("/");
	return (
		repositoryPartCountList.includes(partList.length) &&
		partList.every((part) => part !== "" && !part.includes(":"))
	);
};

const prFile = (): string => process.env.FAKE_GH_PR ?? "";

const prListOf = (): FakePr[] =>
	existsSync(prFile()) ? JSON.parse(readFileSync(prFile(), "utf8")) : [];

const ownerRepositoryOf = (repository: string): string =>
	repository.split("/").slice(-2).join("/");

const requireRepository = (): string | undefined => {
	const repository = optionOf("--repo");
	if (isRepository(repository)) {
		return repository;
	}
	console.error(`expected the "[HOST/]OWNER/REPO" format, got "${repository}"`);
	return undefined;
};

const keepBody = (): void => {
	const body = optionOf("--body-file");
	const text =
		body === "-" ? readFileSync(stdinFile, "utf8") : readFileSync(body, "utf8");
	writeFileSync(process.env.FAKE_GH_BODY ?? "", text);
};

const listPr = (): number => {
	const repository = requireRepository();
	if (repository === undefined) {
		return 1;
	}
	const head = optionOf("--head");
	const found = prListOf().filter(
		(pr) => pr.repository === repository && pr.head === head,
	);
	console.log(JSON.stringify(found.map((pr) => ({ url: pr.link }))));
	return 0;
};

const wait = (millisecond: number): void => {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, millisecond);
};

const createCountOf = (): number =>
	readFileSync(process.env.FAKE_GH_LOG ?? "", "utf8")
		.split("\n")
		.filter((line) => line !== "")
		.map((line): string[] => JSON.parse(line))
		.filter((call) => call.slice(0, 2).join(" ") === createCommand).length;

const isReleased = (): boolean => {
	const release = process.env.FAKE_GH_CREATE_RELEASE ?? "";
	if (release === "") {
		return true;
	}
	const path = `${release}.${createCountOf()}`;
	while (!existsSync(path) && existsSync(dirname(release))) {
		wait(releaseWaitStep);
	}
	return existsSync(path);
};

const createPr = (): number => {
	const repository = requireRepository();
	if (repository === undefined) {
		return 1;
	}
	if (!isReleased()) {
		console.error(`gh: ${createCommand} was not released`);
		return 1;
	}
	keepBody();
	const prList = prListOf();
	const link = `https://github.com/${ownerRepositoryOf(repository)}/pull/${prList.length + 1}`;
	writeFileSync(
		prFile(),
		JSON.stringify([...prList, { repository, head: optionOf("--head"), link }]),
	);
	console.log(link);
	return 0;
};

const editPr = (): number => {
	const repository = requireRepository();
	if (repository === undefined) {
		return 1;
	}
	keepBody();
	console.log(argumentList[2] ?? "");
	return 0;
};

const viewPr = (): number => {
	const link = argumentList[2] ?? "";
	if (!prListOf().some((pr) => pr.link === link)) {
		console.error(`no pull requests found for branch "${link}"`);
		return 1;
	}
	console.log(
		JSON.stringify({
			state: process.env.FAKE_GH_PR_STATE ?? "OPEN",
			url: link,
		}),
	);
	return 0;
};

const handlerByCommand: Record<string, () => number> = {
	"run list": listRun,
	"run download": downloadRun,
	"issue list": listIssue,
	"issue create": createIssue,
	"label create": accept,
	"pr list": listPr,
	[createCommand]: createPr,
	"pr edit": editPr,
	"pr view": viewPr,
};

const main = (): number => {
	appendFileSync(
		process.env.FAKE_GH_LOG ?? "",
		`${JSON.stringify(argumentList)}\n`,
	);
	const tokenLog = process.env.FAKE_GH_TOKEN_LOG ?? "";
	if (tokenLog !== "") {
		appendFileSync(
			tokenLog,
			`${JSON.stringify(process.env.GH_TOKEN ?? null)}\n`,
		);
	}
	if (process.env.FAKE_GH_REFUSED === command) {
		return refuse();
	}
	const handler =
		argumentList[0] === "api" ? askApi : handlerByCommand[command];
	return handler === undefined ? refuse() : handler();
};

process.exitCode = main();
