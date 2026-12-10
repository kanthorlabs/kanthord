import { sessionInputOf } from "./input.ts";
import { report, SessionStatus, write } from "./output.ts";
import { endOtherProcess } from "./process.ts";
import { failed, runPrompt } from "./prompt.ts";
import { trace } from "./trace.ts";

const main = async (): Promise<number> => {
	try {
		return await runPrompt(sessionInputOf(process.argv.slice(2)));
	} catch (error) {
		trace("session.prompt.rejected");
		await endOtherProcess();
		trace("session.other-process.ended");
		await write(process.stderr, "\n");
		await report(failed(error));
		return SessionStatus.error;
	}
};

const status = await main();
trace("session.exit");
process.exit(status);
