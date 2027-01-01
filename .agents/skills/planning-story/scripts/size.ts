import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

type Story = {
	file: string;
	name: string;
	wordCount: number;
	criterionCount: number;
};

const root = resolve(import.meta.dirname, "../../../..");
const planFolder = join(root, ".agents/plan");
const wordLimit = 900;
const criterionLimit = 7;

// allow-regex: a word of a Requirement ends at white space
const gap = /\s+/;

const splitPart = (text: string, mark: string) =>
	`\n${text}`
		.split(`\n${mark} `)
		.slice(1)
		.map((part): [string, string] => {
			const end = `${part}\n`.indexOf("\n");
			return [part.slice(0, end).trim(), part.slice(end + 1)];
		});

type Heading = { mark: string; title: string };

const findPart = (text: string, { mark, title }: Heading) =>
	splitPart(text, mark).find(([name]) => name === title)?.[1] ?? "";

const countWord = (text: string) =>
	text.split(gap).filter((word) => word !== "").length;

const countCriterion = (text: string) =>
	text.split("\n").filter((line) => line.startsWith("- **")).length;

const readStoryList = async (file: string): Promise<Story[]> => {
	const plan = await readFile(file, "utf8");
	return splitPart(findPart(plan, { mark: "##", title: "Stories" }), "###").map(
		([name, text]) => ({
			file: relative(root, file),
			name,
			wordCount: countWord(
				findPart(text, { mark: "####", title: "Requirement" }),
			),
			criterionCount: countCriterion(
				findPart(text, { mark: "####", title: "Criterion" }),
			),
		}),
	);
};

const isLarge = ({ wordCount, criterionCount }: Story) =>
	wordCount > wordLimit || criterionCount > criterionLimit;

const describe = (story: Story) => {
	const { file, name, wordCount, criterionCount } = story;
	const mark = isLarge(story) ? "too large" : "fits";
	return `${file} ${name}: ${wordCount} words, ${criterionCount} Criteria, ${mark}`;
};

const givenList = process.argv.slice(2).map((file) => resolve(file));
const nameList = await readdir(planFolder);
const planList = nameList
	.filter((name) => name.endsWith(".md"))
	.map((name) => join(planFolder, name));
const fileList = givenList.length > 0 ? givenList : planList;
const foundList = await Array.fromAsync(fileList, readStoryList);
const storyList = foundList.flat();
const largeList = storyList.filter(isLarge);

console.log(storyList.map(describe).join("\n"));
console.log(
	`${largeList.length} of ${storyList.length} stories are too large. A story has at most ${wordLimit} words in its Requirement and ${criterionLimit} Criteria.`,
);
process.exitCode = largeList.length === 0 ? 0 : 1;
