export const exitCodeByErrorCode = {
	"error.cli.command.unknown": 2,
	"error.cli.option.unknown": 2,
	"error.cli.option.repeated": 2,
	"error.cli.internal.unexpected": 1,
} as const;

export type Failure = {
	code: keyof typeof exitCodeByErrorCode;
	message: string;
	detail: Record<string, string>;
};
