import { z } from "zod";
import { TextList } from "./text.ts";

export const functionOf = <Value>() =>
	z.custom<Value>((value) => typeof value === "function");

export const withMethod = <Value>(nameList: string[]) => {
	const methodList = z.parse(TextList, nameList);
	return z.custom<Value>(
		(value) =>
			typeof value === "object" &&
			value !== null &&
			methodList.every(
				(name) => typeof Reflect.get(value, name) === "function",
			),
	);
};
