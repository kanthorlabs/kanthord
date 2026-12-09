import {
	ContainerError,
	ErrorCode,
	reservedVariableNameList,
	reservedVariablePrefixList,
	VariableName,
} from "@kanthord/contracts/src/v1/agent.ts";

type Rule = (name: string, params: VariableParams) => boolean;

interface VariableParams {
	imageNameList: string[];
	earlierList: string[];
}

interface VariableRule {
	code: string;
	isBroken: Rule;
	isNameShown: boolean;
}

const isReserved = (name: string, params: VariableParams): boolean =>
	params.imageNameList.includes(name) ||
	reservedVariableNameList.some((reserved) => reserved === name) ||
	reservedVariablePrefixList.some((prefix) => name.startsWith(prefix));

const ruleList: VariableRule[] = [
	{
		code: ErrorCode.envMalformed,
		isBroken: (name) => !VariableName.safeParse(name).success,
		isNameShown: false,
	},
	{
		code: ErrorCode.envMissing,
		isBroken: (name) => !Object.hasOwn(process.env, name),
		isNameShown: false,
	},
	{
		code: ErrorCode.envDuplicate,
		isBroken: (name: string, params: VariableParams) =>
			params.earlierList.includes(name),
		isNameShown: true,
	},
	{ code: ErrorCode.envReserved, isBroken: isReserved, isNameShown: true },
];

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
		const params = { imageNameList, earlierList: nameList.slice(0, position) };
		const rule = ruleList.find((item) => item.isBroken(name, params));
		if (rule !== undefined) {
			throw new ContainerError(rule.code, {
				detail: rule.isNameShown
					? { name }
					: { option: "env", position: position + 1 },
			});
		}
	}
};

export const variableArgumentListOf = (nameList: string[]): string[] =>
	nameList.flatMap((name) => ["--env", name]);
