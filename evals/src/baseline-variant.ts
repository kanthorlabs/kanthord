import { z } from "zod";
import { GateError, GateErrorCode } from "./baseline-contract.ts";
import type { Report, VariantReport } from "./report-contract.ts";
import type { VariantName } from "./report-read.ts";

export const requireVariant = (
	reportFile: Report,
	variant: VariantName,
): VariantReport => {
	const input = z.parse(z.custom<VariantName>(), variant);
	const found = z
		.parse(z.custom<Report>(), reportFile)
		.variant.find(
			(item) =>
				item.arm === input.arm &&
				item.model === input.model &&
				item.pass_rate !== undefined,
		);
	if (found === undefined) {
		throw new GateError(GateErrorCode.variantMissing, {
			detail: { run: reportFile.run, arm: input.arm, model: input.model },
		});
	}
	return found;
};
