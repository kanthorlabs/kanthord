import { fileList } from "./process/file-list.ts";

const program = "src";

const nestedList = fileList.filter((file) => {
	const [root, ...folderList] = file.split("/").slice(0, -1);
	return root === program && folderList.includes(program);
});

for (const file of nestedList) {
	console.error(
		`${file}: boundaries: a folder ${program} inside ${program}/ would be judged by the wrong folder. Give it another name.`,
	);
}
process.exitCode = nestedList.length === 0 ? 0 : 1;
