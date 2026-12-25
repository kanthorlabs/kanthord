import { defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";
import {
	readReference,
	referenceQuery,
	stripPrefix,
} from "./module-reference.ts";

const piScope = "@earendil-works/";

const piFolderList = ["src/harness/"];

const processFolderList = ["src/git/", "src/platform/", "src/sandbox/"];

const fileFolderList = ["src/store/", "src/config/"];

const folderListByModule = new Map([
	["child_process", processFolderList],
	["fs", fileFolderList],
	["fs/promises", fileFolderList],
]);

const pathPrefixList = ["./", "../", "/", "file:"];

const isPath = (name: string) =>
	name === "." ||
	name === ".." ||
	pathPrefixList.some((prefix) => name.startsWith(prefix));

const stepInto = (partList: string[] | undefined, part: string) => {
	if (part !== "..") return partList && [...partList, part];
	return partList?.length ? partList.slice(0, -1) : undefined;
};

const isLeaving = (file: string, name: string) => {
	if (name.startsWith("/") || name.startsWith("file:")) return true;
	const target = name
		.split("/")
		.filter((part) => part !== "" && part !== ".")
		.reduce(stepInto, file.split("/").slice(0, -1));
	return target?.[0] !== "src";
};

const isManifest = (file: string, name: string) =>
	file === "src/command.ts" && name === "../package.json";

const findReason = (file: string, name: string) => {
	if (isPath(name)) {
		return isLeaving(file, name) && !isManifest(file, name)
			? `${name} leaves src/. The program imports only its own code.`
			: undefined;
	}
	const folderList = name.startsWith(piScope)
		? piFolderList
		: folderListByModule.get(stripPrefix(name));
	const isAllowed = folderList?.some((folder) => file.startsWith(folder));
	return isAllowed === false
		? `import ${name} only in ${folderList?.join(" or ")}.`
		: undefined;
};

export const crossedBoundary = defineRule({
	query: referenceQuery,
	run(node, context) {
		const reference = readReference(node);
		if (reference === undefined) return;
		const file = context.filePath.slice(
			context.filePath.lastIndexOf("/src/") + 1,
		);
		const reason =
			reference.name === undefined
				? "write the name of the module as a plain string."
				: findReason(file, reference.name);
		if (reason === undefined) return;
		registerDiagnostic(node, "error", `boundaries: ${reason}`);
	},
});
