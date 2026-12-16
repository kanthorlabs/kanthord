export type ScopeName = "doc" | "test" | "full";

export interface Scope {
	name: ScopeName;
	testFileList: string[];
}

const docDirectory = "docs/";
const planDirectory = ".agents/plans/";
const docFileSet = new Set(["LICENSE", ".github/dbc/prompt.md"]);
const docEnding = ".md";
const skillDirectory = ".agents/skills/";
const skillFile = "SKILL.md";
const testDirectory = "e2e/";
const testEnding = ".test.ts";
const separator = "/";

const rankOf: Record<ScopeName, number> = { doc: 0, test: 1, full: 2 };

const isRootDoc = (path: string): boolean =>
	!path.includes(separator) && path.endsWith(docEnding);

const isSkillDoc = (path: string): boolean => {
	const partList = path.slice(skillDirectory.length).split(separator);
	return (
		path.startsWith(skillDirectory) &&
		partList.length === 2 &&
		partList[1] === skillFile
	);
};

const isDoc = (path: string): boolean =>
	(path.startsWith(docDirectory) && path.endsWith(docEnding)) ||
	(path.startsWith(planDirectory) && path.endsWith(docEnding)) ||
	docFileSet.has(path) ||
	isRootDoc(path) ||
	isSkillDoc(path);

const isTest = (path: string): boolean =>
	path.startsWith(testDirectory) &&
	path.endsWith(testEnding) &&
	!path.slice(testDirectory.length).includes(separator);

const scopeNameOf = (path: string): ScopeName => {
	if (isDoc(path)) {
		return "doc";
	}
	return isTest(path) ? "test" : "full";
};

export const scopeOf = (changedFileList: string[]): Scope => {
	const name = changedFileList
		.map(scopeNameOf)
		.reduce<ScopeName>(
			(widest, next) => (rankOf[next] > rankOf[widest] ? next : widest),
			"doc",
		);
	return {
		name,
		testFileList: name === "test" ? changedFileList.filter(isTest) : [],
	};
};
