import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { makeFolder, setMode } from "./support/file.ts";
import {
	assertRefused,
	createProject,
	listProject,
	projectText,
	writeProjectFile,
} from "./support/project.ts";
import { createInstance, hasStore } from "./support/remote.ts";

type Change = { from: string; to: string; property: string };

const unreadable = "error.project.record.unreadable";

const lastItem =
	"- A reset takes less than 2 minutes, from the request to the new password.\n";

const firstItem = "- 90% of password resets finish without a support ticket.";

const objectiveText =
	"A user can recover an account without contacting support.";

const keySection = `## Key Results\n\n${firstItem}\n${lastItem}`;

const assertInvalid = async (changeList: Change[]) => {
	await using home = await createInstance();
	for (const { from, to, property } of changeList) {
		assert.ok(projectText.includes(from), from);
		const text = projectText.replace(from, () => to);
		const file = await writeProjectFile(home.path, text);

		const result = await createProject(home.path, file);

		assert.equal(result.status, 1, `${text}${result.stdout}`);
		assertRefused(result, {
			code: "error.project.record.invalid",
			detail: { file, property },
		});
	}
	assert.equal(await hasStore(home.path), false);
};

const addAfterList = (text: string, property: string) => ({
	from: lastItem,
	to: `${lastItem}${text}`,
	property,
});

const replaceItem = (to: string) => ({
	from: firstItem,
	to,
	property: "key_results",
});

test("refuses a file that does not exist and stores nothing", async () => {
	await using home = await createInstance();
	const file = join(home.path, "missing.md");

	const result = await createProject(home.path, "missing.md");

	assertRefused(result, { code: unreadable, detail: { file } });
	assert.deepEqual(await listProject(home.path), []);
	assert.equal(await hasStore(home.path), false);
});

test("edge: refuses a file without frontmatter or with YAML that cannot be read", async () => {
	await using home = await createInstance();

	for (const text of [
		"",
		"# Account recovery\n",
		projectText.replace("version: 1", 'version: "1'),
		projectText.replace("version: 1", "version: 1\nversion: 1"),
		projectText.replace("version: 1\nname: account-recovery", "- version"),
	]) {
		const file = await writeProjectFile(home.path, text);

		const result = await createProject(home.path, file);

		assertRefused(result, { code: unreadable, detail: { file } });
	}
	assert.equal(await hasStore(home.path), false);
});

test("edge: refuses a frontmatter with the key __proto__ at any depth", async () => {
	await using home = await createInstance();

	for (const text of [
		projectText.replace("version: 1", "version: 1\n__proto__: x"),
		projectText.replace("version: 1", "version: 1\nlist: [{ __proto__: x }]"),
	]) {
		const file = await writeProjectFile(home.path, text);

		const result = await createProject(home.path, file);

		assertRefused(result, { code: unreadable, detail: { file } });
	}
	assert.equal(await hasStore(home.path), false);
});

test("edge: refuses a folder and a file without permission", async () => {
	await using home = await createInstance();
	const folder = join(home.path, "folder.md");
	await makeFolder(folder);
	const file = await writeProjectFile(home.path, projectText);
	await setMode(file, 0);

	for (const path of [folder, file]) {
		const result = await createProject(home.path, path);

		assertRefused(result, { code: unreadable, detail: { file: path } });
	}
	assert.equal(await hasStore(home.path), false);
});

test("edge: names the property of the frontmatter that is wrong", async () => {
	const name = "name: account-recovery";

	await assertInvalid([
		{ from: "version: 1", to: "version: 2", property: "version" },
		{ from: "version: 1\n", to: "", property: "version" },
		{ from: name, to: "name: a--b", property: "name" },
		{ from: name, to: "name: 2026", property: "name" },
		{ from: `${name}\n`, to: "", property: "name" },
		{ from: name, to: `${name}\nid: project_1`, property: "id" },
		{ from: name, to: `${name}\ncolour: red`, property: "colour" },
	]);
});

test("edge: refuses a body with a wrong title", async () => {
	const title = "# Account recovery";
	const property = "title";

	await assertInvalid([
		{ from: `${title}\n`, to: "", property },
		{ from: title, to: "## Account recovery", property: "title" },
		{ from: title, to: "#", property },
		{ from: title, to: "Account\nrecovery\n===", property },
		{ from: title, to: "# Account recovery #\n# Again", property },
		{ from: title, to: "Account recovery #\n===", property },
		{ from: title, to: `${title}\n\nText`, property },
		{ from: title, to: `Text\n\n${title}`, property },
		{ from: title, to: `${title}\n\n## Notes`, property },
		{ from: title, to: `${title}\n\n[a]: /one\n[a]: /two`, property },
		{ from: objectiveText, to: "# Another", property },
		addAfterList("\n# Another\n", property),
	]);
});

test("edge: refuses a body with a wrong Objective", async () => {
	const property = "objective";

	await assertInvalid([
		{ from: `## Objective\n\n${objectiveText}\n\n`, to: "", property },
		{ from: `${objectiveText}\n\n`, to: "", property },
		{ from: "## Objective", to: "## Goal", property },
		{ from: "## Key Results", to: "## Notes\n\n## Key Results", property },
		{ from: keySection, to: "## Notes\n\nText\n", property },
	]);
});

test("edge: refuses a body with wrong Key Results", async () => {
	const property = "key_results";
	const defined = `[a]: /one\n\n${objectiveText}`;

	await assertInvalid([
		{ from: keySection, to: "", property },
		{ from: keySection, to: "## Key Results\n", property },
		{ from: keySection, to: "## Key Results\n\nText\n", property },
		{ from: "## Key Results", to: "## Key Results\n\nText", property },
		addAfterList("\nText\n", property),
		addAfterList("\n## Notes\n", property),
		addAfterList("\n* Another list\n", property),
		addAfterList("\n---\n", property),
		addAfterList("\n[a]: /one\n", property),
		{
			from: `${objectiveText}\n\n${keySection}`,
			to: `${defined}\n\n${keySection}\n[a]: /two\n`,
			property,
		},
		replaceItem("- first\n  second line"),
		replaceItem("- first\nsecond line"),
		replaceItem("- first\n\n  second paragraph"),
		replaceItem("- first\n  - nested"),
		replaceItem("- - nested"),
		replaceItem("- [ ] open"),
		replaceItem("- [x] done"),
		replaceItem("- [ ]"),
		replaceItem("-"),
		replaceItem("- --"),
		addAfterList("- \n", property),
	]);
});
