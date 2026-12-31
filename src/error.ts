import { z } from "zod";

export const exitCodeByErrorCode = {
	"error.cli.option.value_missing": 2,
	"error.cli.command.unknown": 2,
	"error.cli.option.unknown": 2,
	"error.cli.option.repeated": 2,
	"error.cli.argument.missing": 2,
	"error.cli.argument.unexpected": 2,
	"error.cli.argument.invalid": 2,
	"error.cli.option.invalid": 2,
	"error.cli.option.missing": 2,
	"error.cli.internal.unexpected": 1,
	"error.config.file.missing": 1,
	"error.config.file.unreadable": 1,
	"error.config.file.invalid": 1,
	"error.store.connection.failed": 1,
	"error.store.repository.unknown": 1,
	"error.store.project.unknown": 1,
	"error.store.project.conflict": 1,
	"error.store.project.locked": 1,
	"error.store.task.unknown": 1,
	"error.store.task.conflict": 1,
	"error.store.task.locked": 1,
	"error.store.execution.unknown": 1,
	"error.repository.record.unreadable": 1,
	"error.repository.record.invalid": 1,
	"error.repository.platform.unsupported": 1,
	"error.repository.name.taken": 1,
	"error.repository.address.unreachable": 1,
	"error.repository.branch.unknown": 1,
	"error.project.record.unreadable": 1,
	"error.project.record.invalid": 1,
	"error.project.name.taken": 1,
	"error.project.field.immutable": 1,
	"error.project.binding.immutable": 1,
	"error.project.binding.unknown": 1,
	"error.project.binding.in_use": 1,
	"error.execution.record.unreadable": 1,
	"error.execution.record.invalid": 1,
	"error.task.record.unreadable": 1,
	"error.task.record.invalid": 1,
	"error.task.record.in_use": 1,
	"error.task.field.immutable": 1,
	"error.task.status.not_allowed": 1,
	"error.task.binding.unknown": 1,
	"error.task.criterion.unmatched": 1,
	"error.task.comment.inline": 1,
	"error.task.name.taken": 1,
	"error.task.dependency.unknown": 1,
	"error.task.dependency.discarded": 1,
	"error.task.dependency.cyclic": 1,
	"error.task.dependency.ref_target_mismatch": 1,
	"error.agent.model.unknown": 1,
	"error.agent.login.missing": 1,
} as const;

export type Failure = {
	code: keyof typeof exitCodeByErrorCode;
	message: string;
	detail: Record<string, string | number | string[]>;
};

export type Refusal = { failure: Failure };

export type Rejection = { failureList: Failure[] };

const failureSchema = z.custom<Failure>();

export const renderFailure = (failure: Failure) => {
	const checkedFailure = z.parse(failureSchema, failure);
	const { code, message, detail } = checkedFailure;
	return `${code}: ${message} ${JSON.stringify(detail)}`;
};
