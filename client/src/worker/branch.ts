import {
	type BranchPart,
	BranchPartKind,
	branchPartListOf,
	defaultBranchPattern,
} from "@kanthord/contracts/src/v1/branch.ts";
import { RepositoryConfig } from "@kanthord/contracts/src/v1/client.ts";
import {
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { Task } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";

export const RepositoryConfigMap = z.record(z.string(), RepositoryConfig);
export type RepositoryConfigMap = z.infer<typeof RepositoryConfigMap>;

const positionSeparator = "#";

const addressOf = (binding: string): string => {
	const text = binding.trim();
	const hash = text.indexOf(positionSeparator);
	return hash === -1 ? text : text.slice(0, hash);
};

const patternOf = (task: Task, configMap: RepositoryConfigMap): string => {
	const binding = task.bindings?.repository;
	const address = binding === undefined ? "" : addressOf(binding);
	return Object.hasOwn(configMap, address)
		? (configMap[address]?.branch ?? defaultBranchPattern)
		: defaultBranchPattern;
};

const annotationOf = (task: Task, key: string): string => {
	const annotation = task.annotation ?? {};
	const value = Object.hasOwn(annotation, key) ? annotation[key] : undefined;
	if (value === undefined) {
		throw new RepositoryError(RepositoryErrorCode.branchAnnotationMissing, {
			detail: { key },
		});
	}
	return value;
};

const filledOf = (part: BranchPart, task: Task): string => {
	if (part.kind === BranchPartKind.taskId) {
		return task.id;
	}
	return part.kind === BranchPartKind.annotation
		? annotationOf(task, part.value)
		: part.value;
};

export const branchOf = (
	task: Task,
	configMap: RepositoryConfigMap,
): string => {
	z.parse(Task, task);
	z.parse(RepositoryConfigMap, configMap);
	return (branchPartListOf(patternOf(task, configMap)) ?? [])
		.map((part) => filledOf(part, task))
		.join("");
};
