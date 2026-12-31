import { z } from "zod";
import type { Refusal } from "../error.ts";
import { keySchema } from "../key.ts";
import { readTaskList } from "../task/read.ts";
import { finishedList } from "../task/record.ts";
import { bindingKindList } from "./binding.ts";
import { type ProjectState, projectIdSchema, stateSchema } from "./record.ts";
import { refuseUnknownBinding, refuseUsed } from "./refusal.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	id: projectIdSchema,
	state: stateSchema,
	kind: z.enum(bindingKindList),
	binding: keySchema,
});

type Request = z.infer<typeof requestSchema>;

type Removed = { bindings: ProjectState["bindings"] };

export const removeBinding = async (
	url: string,
	request: Request,
): Promise<Removed | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const { id, state, kind, binding } = checkedRequest;
	const bindingList = state.bindings[kind];
	const keptList = bindingList.filter(({ name }) => name !== binding);
	if (keptList.length === bindingList.length) {
		return refuseUnknownBinding({ kind, binding });
	}
	const holder = { id, status: state.status };
	const entryByKey = await readTaskList(checkedUrl, holder);
	const entryList = [...entryByKey.values()];
	const [broken] = entryList.flatMap((entry) =>
		"failure" in entry ? [entry] : [],
	);
	if (broken !== undefined) return broken;
	const userList = entryList.flatMap((entry) => {
		if ("failure" in entry) return [];
		const { name, bindings, state } = entry.task;
		const isUser =
			bindings[kind].name === binding && !finishedList.includes(state.status);
		return isUser ? [name] : [];
	});
	if (userList.length > 0) {
		return refuseUsed({ kind, binding }, userList.sort());
	}
	return { bindings: { ...state.bindings, [kind]: keptList } };
};
