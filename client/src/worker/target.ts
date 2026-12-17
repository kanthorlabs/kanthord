import {
	githubRepositoryKey,
	githubRepositoryOf,
} from "@kanthord/contracts/src/v1/git-host.ts";
import { parseRepository } from "@kanthord/contracts/src/v1/repository.ts";
import { Task } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";

const positionSeparator = "#";

const externalOf = (task: Task): string | undefined => {
	const externalMap = task.externals ?? {};
	return Object.hasOwn(externalMap, githubRepositoryKey)
		? externalMap[githubRepositoryKey]
		: undefined;
};

const addressOf = (binding: string): string => {
	const text = binding.trim();
	return text.slice(0, text.indexOf(positionSeparator));
};

export const workBindingOf = (value: Task): string | undefined => {
	const task = z.parse(Task, value);
	const binding = task.bindings?.repository;
	const external = externalOf(task);
	if (binding === undefined || external === undefined) {
		return binding;
	}
	return `${addressOf(binding)}${positionSeparator}${parseRepository(external).position}`;
};

export const prRepositoryOf = (value: Task): string | undefined => {
	const task = z.parse(Task, value);
	return githubRepositoryOf(
		externalOf(task) ?? task.bindings?.repository ?? "",
	);
};
