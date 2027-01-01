import { access, readdir, readFile } from "node:fs/promises";

const folder = ".github/workflows";
const suffixList = [".yml", ".yaml"];

// allow-regex: finds the key uses in block and flow style YAML
const actionKey = /(^|[\s{[,])["']?uses["']?\s*:/;

const pinnedAction =
	// allow-regex: a step that names a local action or a full commit id
	/^\s*(- +)?uses: +(["']?)(\.\/[^\s"']*|[^\s"'@]+@[0-9a-f]{40})\2( +#.*)?$/;

// allow-regex: finds the key permissions at the top level
const permissionKey = /^permissions:(\s|$)/;

const exactCorepack =
	// allow-regex: a step that installs one exact version of Corepack and enables it
	/^\s*(- )?(run: )?npm install --global corepack@\d+\.\d+\.\d+ && corepack enable$/;

const isComment = (line: string) => line.trimStart().startsWith("#");

const isUnpinned = (line: string) =>
	!isComment(line) && actionKey.test(line) && !pinnedAction.test(line);

const isLooseCorepack = (line: string) =>
	!isComment(line) && line.includes("corepack") && !exactCorepack.test(line);

const listReason = (line: string) => [
	...(isUnpinned(line)
		? ["pin the action to a full commit id, written as uses: <action>@<id>."]
		: []),
	...(isLooseCorepack(line)
		? [
				"install an exact version of Corepack, written as npm install --global corepack@<version> && corepack enable.",
			]
		: []),
];

const hasPath = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

const findRefusalList = async (file: string) => {
	const text = await readFile(file, "utf8");
	const lineList = text.split("\n").map((line) => line.trimEnd());
	const lineRefusalList = lineList.flatMap((line, index) =>
		listReason(line).map((reason) => `${file}:${index + 1}: ci: ${reason}`),
	);
	if (lineList.some((line) => permissionKey.test(line))) {
		return lineRefusalList;
	}
	return [
		`${file}: ci: the workflow has no permissions at its top level.`,
		...lineRefusalList,
	];
};

const nameList = (await hasPath(folder)) ? await readdir(folder) : [];
const workflowList = nameList.filter((name) =>
	suffixList.some((suffix) => name.endsWith(suffix)),
);
const foundList = await Array.fromAsync(workflowList, (name) =>
	findRefusalList(`${folder}/${name}`),
);
const refusalList = foundList.flat();

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
