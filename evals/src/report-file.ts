import { readFile } from "node:fs/promises";
import { z } from "zod";
import { Report, ReportError, ReportErrorCode } from "./report-contract.ts";

const jsonOf = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

export const readReportFile = async (path: string): Promise<Report> => {
	const input = z.parse(z.string(), path);
	const parsed = Report.safeParse(
		jsonOf(await readFile(input, "utf8").catch(() => "")),
	);
	if (!parsed.success) {
		throw new ReportError(ReportErrorCode.fileInvalid, {
			detail: { path: input },
		});
	}
	return parsed.data;
};
