import { Text, TextList } from "@kanthord/contracts/src/text.ts";
import {
	ContainerError,
	ErrorCode,
	variablePlaceOf,
} from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";

export const imageNameListOf = (text: string): string[] => {
	const list: unknown = JSON.parse(z.parse(Text, text));
	return Array.isArray(list)
		? list.map((item) => String(item).split("=")[0] ?? "")
		: [];
};

export const requireVariableList = (
	nameList: string[],
	imageNameList: string[],
): void => {
	const imageList = z.parse(TextList, imageNameList);
	for (const [position, name] of z.parse(TextList, nameList).entries()) {
		if (!Object.hasOwn(process.env, name)) {
			throw new ContainerError(ErrorCode.envMissing, {
				detail: variablePlaceOf(position),
			});
		}
		if (imageList.includes(name)) {
			throw new ContainerError(ErrorCode.envReserved, { detail: { name } });
		}
	}
};

export const variableArgumentListOf = (nameList: string[]): string[] =>
	z.parse(TextList, nameList).flatMap((name) => ["--env", name]);
