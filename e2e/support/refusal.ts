import { z } from "zod";
import { textSchema } from "./schema.ts";

export const listPluginRefusal = (output: string) => {
	const checkedOutput = z.parse(textSchema, output);
	const lineList = checkedOutput
		.split("\n")
		.filter((line) => line.trim() !== "");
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

export const listScriptRefusal = (output: string, check: string) => {
	const checkedOutput = z.parse(textSchema, output);
	const checkedCheck = z.parse(textSchema, check);
	return checkedOutput
		.split("\n")
		.filter((line) => line.includes(`: ${checkedCheck}: `))
		.map((line) => line.split(`: ${checkedCheck}: `)[0])
		.sort();
};
