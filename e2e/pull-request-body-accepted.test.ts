import { test } from "node:test";
import {
	assertAccepted,
	checkBody,
	codeBlock,
	writeBody,
} from "./support/pull-request-body.ts";

test("accepts a body with the four parts", () => {
	const body = writeBody({
		"## Conclusion": "The check is built. The owner merges.",
		"## Data structures": codeBlock,
		"## Details": "- `node --run check` passes.\n\n### Evidence\n\nTests.",
	});
	assertAccepted(checkBody(body, "checks/pull-request-body.ts\ne2e/a.ts\n"));
});

test("edge: accepts None as a part", () => {
	assertAccepted(checkBody(writeBody()));
});

test("edge: accepts lines that end with a carriage return", () => {
	assertAccepted(checkBody(writeBody().replaceAll("\n", "\r\n")));
});

test("edge: accepts a heading inside a code block", () => {
	const block = ["```md", "## Summary", "## Conclusion", "```"].join("\n");
	assertAccepted(checkBody(writeBody({ "## Details": block })));
});

test("edge: accepts empty lines before the first heading", () => {
	assertAccepted(checkBody(`\n\r\n\n${writeBody()}`));
});

test("edge: accepts changed paths outside docs/reference/ without a code block", () => {
	const pathText = [
		"docs/README.md",
		"docs/reference-old.md",
		"e2e/docs/reference/task.md",
		"",
	].join("\n");
	assertAccepted(checkBody(writeBody(), pathText));
});

test("edge: accepts a path file without a path", () => {
	assertAccepted(checkBody(writeBody(), ""));
});
