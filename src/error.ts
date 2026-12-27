export const exitCodeByErrorCode = {
	"error.cli.option.value_missing": 2,
	"error.cli.command.unknown": 2,
	"error.cli.option.unknown": 2,
	"error.cli.option.repeated": 2,
	"error.cli.argument.missing": 2,
	"error.cli.argument.unexpected": 2,
	"error.cli.argument.invalid": 2,
	"error.cli.option.invalid": 2,
	"error.cli.internal.unexpected": 1,
	"error.config.file.missing": 1,
	"error.config.file.unreadable": 1,
	"error.config.file.invalid": 1,
	"error.store.connection.failed": 1,
	"error.store.repository.unknown": 1,
	"error.store.project.unknown": 1,
	"error.repository.record.unreadable": 1,
	"error.repository.record.invalid": 1,
	"error.repository.platform.unsupported": 1,
	"error.repository.name.taken": 1,
	"error.repository.address.unreachable": 1,
	"error.project.record.unreadable": 1,
	"error.project.record.invalid": 1,
	"error.project.name.taken": 1,
} as const;

export type Failure = {
	code: keyof typeof exitCodeByErrorCode;
	message: string;
	detail: Record<string, string>;
};

export type Refusal = { failure: Failure };
