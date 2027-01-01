import { test } from "node:test";
import {
	assertAccepted,
	checkBody,
	codeBlock,
	writeBody,
} from "./support/pull-request-body.ts";

test("accepts a body with the four parts", async () => {
	const body = writeBody({
		"## Conclusion": "The check is built. The owner merges.",
		"## Data structures": codeBlock,
		"## Details": "- `node --run check` passes.\n\n### Evidence\n\nTests.",
	});
	assertAccepted(
		await checkBody(body, "checks/pull-request-body.ts\ne2e/a.ts\n"),
	);
});

test("edge: accepts None as a part", async () => {
	assertAccepted(await checkBody(writeBody()));
});

test("edge: accepts lines that end with a carriage return", async () => {
	assertAccepted(await checkBody(writeBody().replaceAll("\n", "\r\n")));
});

test("edge: accepts a heading inside a code block", async () => {
	const block = ["```md", "## Summary", "## Conclusion", "```"].join("\n");
	assertAccepted(await checkBody(writeBody({ "## Details": block })));
});

test("edge: accepts empty lines before the first heading", async () => {
	assertAccepted(await checkBody(`\n\r\n\n${writeBody()}`));
});

test("edge: accepts changed paths outside docs/reference/ without a code block", async () => {
	const pathText = [
		"docs/README.md",
		"docs/reference-old.md",
		"e2e/docs/reference/task.md",
		"",
	].join("\n");
	assertAccepted(await checkBody(writeBody(), pathText));
});

test("edge: accepts a path file without a path", async () => {
	assertAccepted(await checkBody(writeBody(), ""));
});
