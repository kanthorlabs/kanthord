import { errorListOf } from "@kanthord/contracts/src/error.ts";
import { toLine } from "@kanthord/contracts/src/text.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { ExecutionLine } from "./worker/coder.ts";

const outcomeNameByStatus: Record<Outcome, string> = {
	[TaskStatus.completed]: "completed",
	[TaskStatus.blocked]: "blocked",
};

export const writeLine = (value: ExecutionLine): void => {
	const line = z.parse(ExecutionLine, value);
	process.stdout.write(
		`${JSON.stringify({
			task_id: line.taskId,
			execution_id: line.executionId,
			outcome: outcomeNameByStatus[line.outcome],
			pr: line.pr,
		})}\n`,
	);
};

export const report = (error: unknown): void => {
	for (const item of errorListOf(z.parse(z.unknown(), error))) {
		const { file, ...detail } = item.detail;
		const place = file === undefined ? "" : `${toLine(String(file))}: `;
		const note =
			Object.keys(detail).length === 0
				? ""
				: ` ${toLine(JSON.stringify(detail))}`;
		process.stderr.write(`${place}${item.code}${note}\n`);
	}
};
