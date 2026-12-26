import { test } from "node:test";
import {
	assertRefused,
	checkBody,
	headingList,
	runBodyCheck,
	writeBody,
	writePart,
} from "./support/pull-request-body.ts";

const writeHeadingList = (list: (string | undefined)[]) =>
	list.map((heading = "") => writePart(heading)).join("\n");

const [conclusion, decision, data, detail] = headingList;

test("refuses a body with a missing part", () => {
	for (const missing of headingList) {
		const list = headingList.filter((heading) => heading !== missing);
		assertRefused(checkBody(writeHeadingList(list)));
	}
});

test("edge: refuses the parts in a wrong order", () => {
	const list = [conclusion, data, decision, detail];
	assertRefused(checkBody(writeHeadingList(list)));
});

test("edge: refuses a part twice", () => {
	const list = [...headingList, detail];
	assertRefused(checkBody(writeHeadingList(list)));
});

test("edge: refuses another heading", () => {
	assertRefused(checkBody(`${writeBody()}\n## Summary\nText.\n`));
	assertRefused(checkBody(writeBody().replace("## Details", "## details")));
});

test("edge: refuses text before the first heading", () => {
	assertRefused(checkBody(`A summary.\n\n${writeBody()}`));
	assertRefused(checkBody(`# Title\n${writeBody()}`));
	assertRefused(checkBody(`  \n${writeBody()}`));
});

test("edge: refuses a part with only white space", () => {
	for (const heading of headingList) {
		assertRefused(checkBody(writeBody({ [heading]: " \n\t\r\n" })));
	}
});

test("edge: refuses an empty body", () => {
	assertRefused(checkBody(""));
	assertRefused(checkBody("\n"));
});

test("edge: refuses a heading that a code block holds", () => {
	const body = writeBody({ "## Data structures": "```" });
	assertRefused(checkBody(body));
});

test("edge: writes one line for each broken rule", () => {
	const body = `A summary.\n${writeHeadingList([conclusion, detail])}\n## Summary\n`;
	assertRefused(checkBody(body, "docs/reference/config.md\n"), 4);
});

test("edge: refuses a call without both files and with an unreadable one", () => {
	assertRefused(runBodyCheck([]));
	assertRefused(runBodyCheck([import.meta.filename]));
	assertRefused(runBodyCheck(["missing-body", import.meta.filename]));
	assertRefused(runBodyCheck([import.meta.filename, "missing-path"]));
	assertRefused(runBodyCheck([import.meta.dirname, import.meta.filename]));
});
