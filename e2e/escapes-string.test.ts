import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const escapeByName = new Map([
	["unicode", "\\u0065"],
	["brace", "\\u{65}"],
	["hex", "\\x65"],
	["useless", "\\e"],
	["feed", "\\\n"],
	["return", "\\\r"],
	["pair", "\\\r\n"],
	["separator", `\\${String.fromCodePoint(0x2028)}`],
	["paragraph", `\\${String.fromCodePoint(0x2029)}`],
	["digit", "\\01"],
	["eight", "\\08"],
	["backslash", "\\\\\\u0065"],
]);

const writePlace = (sequence: string) => [
	["value", `export const value = "a${sequence}";\n`],
	["single", `export const value = 'a${sequence}';\n`],
	["key", `export const value = { "a${sequence}": 1 };\n`],
	["module", `import "a${sequence}";\n`],
	["import", `import { "a${sequence}" as value } from "node:path";\n`],
	["export", `export { sep as "a${sequence}" } from "node:path";\n`],
	["template", `export const value = \`a${sequence}\`;\n`],
	["tag", `export const value = String.raw\`a${sequence}\`;\n`],
	["type", `export type Value = "a${sequence}";\n`],
	["template-type", `export type Value = \`a${sequence}\${string}\`;\n`],
];

const listCase = () =>
	[...escapeByName].flatMap(([name, sequence]) =>
		writePlace(sequence).map(([place, text]) => [
			`src/${name}/${place}.ts`,
			text,
		]),
	);

test("accepts the escapes of the list, two backslashes and a regular expression", async () => {
	const result = await runStaticCheck({
		"lib/text.ts": [
			'export const value = "\\\\ \\n \\r \\t \\0 \\\\u0065";',
			'export const double = "\' \\"";',
			"export const single = '\\' \"\"';",
			`export const template = \`\\\` \\\${value} \\n\`;`,
			"export const tag = String.raw`\\\\ \\n \\r \\t \\0 \\' \\\" \\` \\$`;",
			'export type Value = "\\\\ \\n \\r \\t \\0 \\\\x";',
			`export type Part = \`\\n\${string}\\t\`;`,
			"// allow-regex: a regular expression is not judged",
			"export const pattern = /\\u0061\\x61/;",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every other escape in every string and template", async () => {
	const caseList = listCase();
	const result = await runStaticCheck(Object.fromEntries(caseList));
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" escapes"),
		),
		caseList.map(([file]) => `${file}:1 escapes`).sort(),
		result.output,
	);
});

test("edge: reports the line where the part of a template starts", async () => {
	const result = await runStaticCheck({
		"lib/part.ts": `export const value = \`\n\${1}\n\\x65\${2}\n\\n\`;\n`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		["lib/part.ts:2 escapes"],
		result.output,
	);
});
