import { readFileSync } from "node:fs";

const typeList = ["feat", "fix", "docs", "style", "refactor", "test", "chore"];
const gitPrefixList = ["Merge ", 'Revert "'];

// allow-regex: the optional scope and the text that follow the type of a subject
const afterType = /^(\([a-z0-9-]+\))?: \S(.*\S)?$/;

const readMessage = (file: string) => {
	try {
		return readFileSync(file, "utf8");
	} catch {
		return undefined;
	}
};

const isAccepted = (subject: string) =>
	gitPrefixList.some((prefix) => subject.startsWith(prefix)) ||
	typeList.some(
		(type) =>
			subject.startsWith(type) && afterType.test(subject.slice(type.length)),
	);

const findRefusal = (message: string | undefined) => {
	if (message === undefined) {
		return "cannot read the message file. Run node checks/commit.ts <file>.";
	}
	const subject = message
		.split("\n")
		.find((line) => line !== "" && !line.startsWith("#"));
	if (subject === undefined) {
		return "the message has no subject.";
	}
	if (isAccepted(subject)) {
		return undefined;
	}
	return `write the subject as <type>(<scope>): <subject> or <type>: <subject>, with one of the types ${typeList.join(", ")}.`;
};

const refusal = findRefusal(readMessage(process.argv[2] ?? ""));
if (refusal !== undefined) {
	console.error(`commit: ${refusal}`);
	process.exitCode = 1;
}
