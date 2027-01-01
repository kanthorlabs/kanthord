import { readFile } from "node:fs/promises";

const dataHeading = "## Data structures";

const headingList = [
	"## Conclusion",
	"## One-way decisions",
	dataHeading,
	"## Details",
];

const headingStart = "## ";

const fence = "```";

const contractFolder = "docs/reference/";

type Part = { heading: string; lineList: string[] };

type Body = { leadList: string[]; partList: Part[] };

const readLineList = async (file: string) => {
	try {
		const text = await readFile(file, "utf8");
		return text
			.split("\n")
			.map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
	} catch {
		return undefined;
	}
};

const splitBody = (lineList: string[]): Body => {
	const leadList: string[] = [];
	const partList: Part[] = [];
	let isInBlock = false;
	for (const line of lineList) {
		if (!isInBlock && line.startsWith(headingStart)) {
			partList.push({ heading: line, lineList: [] });
			continue;
		}
		if (line.startsWith(fence)) isInBlock = !isInBlock;
		(partList.at(-1)?.lineList ?? leadList).push(line);
	}
	return { leadList, partList };
};

const hasCodeBlock = (part: Part) =>
	part.lineList.filter((line) => line.startsWith(fence)).length > 1;

const listRefusal = ({ leadList, partList }: Body, pathList: string[]) => {
	const foundList = partList.map((part) => part.heading);
	const emptyList = partList
		.filter((part) => part.lineList.join("").trim() === "")
		.map((part) => part.heading);
	const isContractChanged = pathList.some((path) =>
		path.startsWith(contractFolder),
	);
	const hasData = partList.some(
		(part) => part.heading === dataHeading && hasCodeBlock(part),
	);
	const ruleList = [
		{
			isBroken: JSON.stringify(foundList) !== JSON.stringify(headingList),
			reason: `write exactly these headings, once each and in this order: ${headingList.join(", ")}. Found: ${foundList.join(", ") || "no heading"}.`,
		},
		{
			isBroken: leadList.some((line) => line !== ""),
			reason: "remove the text before the first heading.",
		},
		{
			isBroken: emptyList.length > 0,
			reason: `write the empty part, or None: ${emptyList.join(", ")}.`,
		},
		{
			isBroken: isContractChanged && !hasData,
			reason: `the pull request changes ${contractFolder}. Show the structure in a code block under ${dataHeading}.`,
		},
	];
	return ruleList.filter((rule) => rule.isBroken).map((rule) => rule.reason);
};

const [bodyFile = "", pathFile = ""] = process.argv.slice(2);
const bodyLineList = await readLineList(bodyFile);
const pathList = await readLineList(pathFile);

const refusalList =
	bodyLineList === undefined || pathList === undefined
		? [
				"cannot read a file. Run node checks/pull-request-body.ts <body file> <path file>.",
			]
		: listRefusal(splitBody(bodyLineList), pathList);

for (const refusal of refusalList) {
	console.error(`pull-request-body: ${refusal}`);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
