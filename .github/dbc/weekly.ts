import {
	type Dirent,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { errorListOf } from "../../contracts/src/error.ts";
import {
	artifact,
	beforeFile,
	environmentOf,
	findingByFileOf,
	gh,
	isAccepted,
	keyOf,
	Repository,
	stateDirectory,
	WeeklyError,
	weeklyDirectory,
} from "./finding.ts";
import { report, summary } from "./report.ts";
import { settle, settledOf } from "./settle.ts";

const workflow = "dbc.yml";
const bitInByte = 8;
const bitInCharacter = 6;
const offsetList = [0, 1, 2];
const usage = [
	"Usage:",
	"  node .github/dbc/weekly.ts restore    Get the findings of the last run that passed, and apply .github/dbc/settled.json.",
	"  node .github/dbc/weekly.ts snapshot   Note the findings before the skill runs.",
	"  node .github/dbc/weekly.ts guard      Refuse a result that holds the key of the model provider.",
	"  node .github/dbc/weekly.ts summary    Count what is new, fixed and open.",
	"  node .github/dbc/weekly.ts report     Open the report issue.",
].join("\n");

const Argument = z.tuple([
	z.enum(["restore", "snapshot", "guard", "summary", "report"]),
]);

const RestoreEnvironment = z.object({
	GITHUB_REPOSITORY: Repository,
	GITHUB_REF_NAME: z.string().min(1),
});

const RunList = z.array(z.looseObject({ databaseId: z.int() }));

const restore = (): void => {
	const environment = environmentOf(RestoreEnvironment);
	const settled = settledOf();
	const repository = environment.GITHUB_REPOSITORY;
	const runList = RunList.parse(
		JSON.parse(
			gh([
				"run",
				"list",
				"--repo",
				repository,
				"--workflow",
				workflow,
				"--branch",
				environment.GITHUB_REF_NAME,
				"--status",
				"success",
				"--limit",
				"1",
				"--json",
				"databaseId",
			]),
		),
	);
	const run = runList[0];
	const isRestored =
		run !== undefined &&
		isAccepted([
			"run",
			"download",
			String(run.databaseId),
			"--repo",
			repository,
			"--name",
			artifact,
			"--dir",
			stateDirectory,
		]);
	console.log(
		isRestored
			? `The findings of run ${run.databaseId} are in ${stateDirectory}.`
			: "No findings of an earlier run. This run is the base.",
	);
	if (isRestored) {
		settle(settled);
	}
};

const snapshot = (): void => {
	keyOf();
	rmSync(weeklyDirectory, { recursive: true, force: true });
	mkdirSync(weeklyDirectory, { recursive: true });
	writeFileSync(beforeFile, JSON.stringify(findingByFileOf()));
};

const alignedFormListOf = (
	key: Buffer,
	encoding: "base64" | "base64url",
): string[] =>
	offsetList.map((offset) =>
		Buffer.concat([Buffer.alloc(offset), key])
			.toString(encoding)
			.slice(
				Math.ceil((offset * bitInByte) / bitInCharacter),
				Math.floor(((offset + key.length) * bitInByte) / bitInCharacter),
			),
	);

const formListOf = (key: string): string[] => {
	const buffer = Buffer.from(key);
	const hex = buffer.toString("hex");
	return [
		key,
		...alignedFormListOf(buffer, "base64"),
		...alignedFormListOf(buffer, "base64url"),
		hex,
		hex.toUpperCase(),
	];
};

const pathOf = (entry: Dirent): string => join(entry.parentPath, entry.name);

const refuseResult = (code: string, file: string): never => {
	rmSync(stateDirectory, { recursive: true, force: true });
	throw new WeeklyError(code, { detail: { file } });
};

const guard = (): void => {
	const formList = formListOf(keyOf());
	const entryList = existsSync(stateDirectory)
		? readdirSync(stateDirectory, { recursive: true, withFileTypes: true })
		: [];
	const linkedFile = entryList.find(
		(entry) => !(entry.isFile() || entry.isDirectory()),
	);
	if (linkedFile !== undefined) {
		refuseResult("error.weekly.file.not_regular", pathOf(linkedFile));
	}
	const leakedFile = entryList
		.filter((entry) => entry.isFile())
		.map(pathOf)
		.find((file) => {
			const content = readFileSync(file);
			return formList.some((form) => content.includes(form));
		});
	if (leakedFile !== undefined) {
		refuseResult("error.weekly.key.leaked", leakedFile);
	}
};

const commandByName = { restore, snapshot, guard, summary, report };

const fail = (error: unknown): number => {
	for (const item of errorListOf(error)) {
		console.error(`${item.code} ${JSON.stringify(item.detail)}`);
	}
	return 1;
};

const main = (): number => {
	const argument = Argument.safeParse(process.argv.slice(2));
	if (!argument.success) {
		console.error(usage);
		return 2;
	}
	try {
		commandByName[argument.data[0]]();
		return 0;
	} catch (error) {
		return fail(error);
	}
};

process.exitCode = main();
