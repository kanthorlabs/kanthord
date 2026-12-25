import { existsSync, readdirSync, readFileSync } from "node:fs";

const folder = ".github/workflows";
const suffixList = [".yml", ".yaml"];

// allow-regex: finds the key uses in block and flow style YAML
const actionKey = /(^|[\s{[,])["']?uses["']?\s*:/;

const pinnedAction =
	// allow-regex: a step that names a local action or a full commit id
	/^\s*(- +)?uses: +(["']?)(\.\/[^\s"']*|[^\s"'@]+@[0-9a-f]{40})\2( +#.*)?$/;

// allow-regex: finds the key permissions at the top level
const permissionKey = /^permissions:(\s|$)/;

const isUnpinned = (line: string) =>
	!line.trimStart().startsWith("#") &&
	actionKey.test(line) &&
	!pinnedAction.test(line);

const findRefusalList = (file: string) => {
	const lineList = readFileSync(file, "utf8")
		.split("\n")
		.map((line) => line.trimEnd());
	const actionRefusalList = lineList.flatMap((line, index) =>
		isUnpinned(line)
			? [
					`${file}:${index + 1}: ci: pin the action to a full commit id, written as uses: <action>@<id>.`,
				]
			: [],
	);
	if (lineList.some((line) => permissionKey.test(line))) {
		return actionRefusalList;
	}
	return [
		`${file}: ci: the workflow has no permissions at its top level.`,
		...actionRefusalList,
	];
};

const nameList = existsSync(folder) ? readdirSync(folder) : [];
const refusalList = nameList
	.filter((name) => suffixList.some((suffix) => name.endsWith(suffix)))
	.flatMap((name) => findRefusalList(`${folder}/${name}`));

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
