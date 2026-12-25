export const listPluginRefusal = (output: string) => {
	const lineList = output.split("\n").filter((line) => line.trim() !== "");
	return lineList
		.flatMap((line, index) => {
			const [place = "", category] = line.split(" ");
			if (category !== "plugin") return [];
			const [file, number] = place.split(":");
			const [, label = ""] = lineList[index + 1]?.trim().split(" ") ?? [];
			return [`${file}:${number} ${label.slice(0, -1)}`];
		})
		.sort();
};

export const listScriptRefusal = (output: string, check: string) =>
	output
		.split("\n")
		.filter((line) => line.includes(`: ${check}: `))
		.map((line) => line.split(`: ${check}: `)[0])
		.sort();
