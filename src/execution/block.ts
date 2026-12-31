import { z } from "zod";
import { projectIdSchema } from "../project/record.ts";
import { open } from "../store/open.ts";
import { absent } from "../store/store.ts";
import { taskIdSchema } from "../task/record.ts";
import {
	executionIdSchema,
	noteSchema,
	renderRecord,
	renderState,
} from "./record.ts";

const urlSchema = z.string().min(1);

const blockSchema = z.strictObject({
	id: executionIdSchema,
	project_id: projectIdSchema,
	task_id: taskIdSchema,
	note: noteSchema,
});

export type Block = z.infer<typeof blockSchema>;

export const storeBlock = async (url: string, block: Block) => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedBlock = z.parse(blockSchema, block);
	const { id, project_id, task_id, note } = checkedBlock;
	const store = open(checkedUrl);
	const target = {
		kind: "execution",
		key: `${project_id}/${task_id}/${id}`,
	} as const;
	const params = { ifVersion: absent };
	const state = renderState({
		outcome: null,
		error: {
			code: "error.execution.block.requested",
			message: "The task was blocked by hand.",
			detail: { note },
		},
		evidence: {},
		updated_at: Date.now(),
	});
	const first = await store.upsert({ ...target, file: "state" }, state, params);
	if (first !== "written") return false;
	const record = renderRecord({ id, task_id, worker_id: null });
	const last = await store.upsert(
		{ ...target, file: "record" },
		record,
		params,
	);
	return last === "written";
};
