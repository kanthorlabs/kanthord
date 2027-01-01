import { test } from "node:test";
import {
	assertAccepted,
	assertRefused,
	checkBody,
	codeBlock,
	writeBody,
} from "./support/pull-request-body.ts";

const pathText = "src/command.ts\ndocs/reference/entities/task.md\n";

test("accepts a code block under Data structures when a reference changes", async () => {
	const body = writeBody({
		"## Data structures": `The record of a task.\n\n${codeBlock}`,
	});
	assertAccepted(await checkBody(body, pathText));
	assertAccepted(
		await checkBody(
			body.replaceAll("\n", "\r\n"),
			pathText.replaceAll("\n", "\r\n"),
		),
	);
});

test("edge: refuses Data structures without a code block", async () => {
	assertRefused(await checkBody(writeBody(), pathText));
	const inline = writeBody({ "## Data structures": "The key ```name```." });
	assertRefused(await checkBody(inline, pathText));
});

test("edge: refuses a code block that only another part holds", async () => {
	const body = writeBody({
		"## One-way decisions": codeBlock,
		"## Details": codeBlock,
	});
	assertRefused(await checkBody(body, pathText));
});

test("edge: refuses a code block that does not end", async () => {
	const body = [
		"## Conclusion",
		"None",
		"## One-way decisions",
		"None",
		"## Details",
		"None",
		"## Data structures",
		"```json",
	].join("\n");
	assertRefused(await checkBody(body, pathText), 2);
});
