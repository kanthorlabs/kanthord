import { sessionInputOf } from "./input.ts";
import { report, SessionStatus, write } from "./output.ts";
import { endOtherProcess } from "./process.ts";
import { failed, runPrompt } from "./prompt.ts";

const main = async (): Promise<number> => {
	try {
		return await runPrompt(sessionInputOf(process.argv.slice(2)));
	} catch (error) {
		await endOtherProcess();
		await write(process.stderr, "\n");
		await report(failed(error));
		return SessionStatus.error;
	}
};

process.exit(await main());
