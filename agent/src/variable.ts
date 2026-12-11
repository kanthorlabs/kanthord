import {
	ContainerError,
	ErrorCode,
	variablePlaceOf,
} from "@kanthord/contracts/src/v1/agent.ts";

export const imageNameListOf = (text: string): string[] => {
	const list: unknown = JSON.parse(text);
	return Array.isArray(list)
		? list.map((item) => String(item).split("=")[0] ?? "")
		: [];
};

export const requireVariableList = (
	nameList: string[],
	imageNameList: string[],
): void => {
	for (const [position, name] of nameList.entries()) {
		if (!Object.hasOwn(process.env, name)) {
			throw new ContainerError(ErrorCode.envMissing, {
				detail: variablePlaceOf(position),
			});
		}
		if (imageNameList.includes(name)) {
			throw new ContainerError(ErrorCode.envReserved, { detail: { name } });
		}
	}
};

export const variableArgumentListOf = (nameList: string[]): string[] =>
	nameList.flatMap((name) => ["--env", name]);
