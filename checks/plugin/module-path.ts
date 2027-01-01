type ModulePath = { file: string; name: string; folder: string };

const pathPrefixList = ["./", "../", "/", "file:"];

export const isPath = (name: string) =>
	name === "." ||
	name === ".." ||
	pathPrefixList.some((prefix) => name.startsWith(prefix));

const stepInto = (partList: string[] | undefined, part: string) => {
	if (part !== "..") return partList && [...partList, part];
	return partList?.length ? partList.slice(0, -1) : undefined;
};

export const isLeaving = ({ file, name, folder }: ModulePath) => {
	if (name.startsWith("/") || name.startsWith("file:")) return true;
	const target = name
		.split("/")
		.filter((part) => part !== "" && part !== ".")
		.reduce(stepInto, file.split("/").slice(0, -1));
	return target?.[0] !== folder;
};
