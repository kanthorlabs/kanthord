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

test("refuses a body with a missing part", async () => {
	for (const missing of headingList) {
		const list = headingList.filter((heading) => heading !== missing);
		assertRefused(await checkBody(writeHeadingList(list)));
	}
});

test("edge: refuses the parts in a wrong order", async () => {
	const list = [conclusion, data, decision, detail];
	assertRefused(await checkBody(writeHeadingList(list)));
});

test("edge: refuses a part twice", async () => {
	const list = [...headingList, detail];
	assertRefused(await checkBody(writeHeadingList(list)));
});

test("edge: refuses another heading", async () => {
	assertRefused(await checkBody(`${writeBody()}\n## Summary\nText.\n`));
	assertRefused(
		await checkBody(writeBody().replace("## Details", "## details")),
	);
});

test("edge: refuses text before the first heading", async () => {
	assertRefused(await checkBody(`A summary.\n\n${writeBody()}`));
	assertRefused(await checkBody(`# Title\n${writeBody()}`));
	assertRefused(await checkBody(`  \n${writeBody()}`));
});

test("edge: refuses a part with only white space", async () => {
	for (const heading of headingList) {
		assertRefused(await checkBody(writeBody({ [heading]: " \n\t\r\n" })));
	}
});

test("edge: refuses an empty body", async () => {
	assertRefused(await checkBody(""));
	assertRefused(await checkBody("\n"));
});

test("edge: refuses a heading that a code block holds", async () => {
	const body = writeBody({ "## Data structures": "```" });
	assertRefused(await checkBody(body));
});

test("edge: writes one line for each broken rule", async () => {
	const body = `A summary.\n${writeHeadingList([conclusion, detail])}\n## Summary\n`;
	assertRefused(await checkBody(body, "docs/reference/config.md\n"), 4);
});

test("edge: refuses a call without both files and with an unreadable one", async () => {
	assertRefused(await runBodyCheck([]));
	assertRefused(await runBodyCheck([import.meta.filename]));
	assertRefused(await runBodyCheck(["missing-body", import.meta.filename]));
	assertRefused(await runBodyCheck([import.meta.filename, "missing-path"]));
	assertRefused(
		await runBodyCheck([import.meta.dirname, import.meta.filename]),
	);
});
