import { z } from "zod";
import { Report, type VariantSide } from "./report-contract.ts";

const noValue = "-";

const cellTextOf = (value: unknown): string =>
	value === undefined ? noValue : String(value);

const rowOf = (cellList: unknown[]): string =>
	`| ${cellList.map(cellTextOf).join(" | ")} |`;

interface Table {
	title: string;
	headList: string[];
}

const tableOf = (table: Table, rowList: unknown[][]): string[] =>
	rowList.length === 0
		? []
		: [
				`## ${table.title}`,
				"",
				rowOf(table.headList),
				rowOf(table.headList.map(() => "---")),
				...rowList.map(rowOf),
				"",
			];

const sideTextOf = (side: VariantSide): string =>
	`${side.arm} ${side.model} (${side.run})`;

const rangeTextOf = (low: number | undefined, high: number | undefined) =>
	low === undefined && high === undefined
		? noValue
		: `${cellTextOf(low)} to ${cellTextOf(high)}`;

export const reportTextOf = (report: Report): string => {
	const input = Report.parse(report);
	const set = input.set;
	return [
		`# Report ${input.run}`,
		"",
		`Set: ${set.kind}${set.commit === undefined ? "" : ` at ${set.commit}`}, ${set.scenario} scenarios, ${set.admitted} admitted.${input.against === undefined ? "" : ` Against: ${input.against}.`}`,
		"",
		...tableOf(
			{
				title: "Variants",
				headList: [
					"Arm",
					"Model",
					"Passed",
					"Failed",
					"Unpublished",
					"Left out",
					"Pass rate",
					"Range",
					"Cost",
					"Signal",
					"Marked",
				],
			},
			input.variant.map((variant) => [
				variant.arm,
				variant.model,
				variant.count.passed,
				variant.count.failed,
				variant.count.unpublished,
				variant.count.left_out,
				variant.pass_rate,
				rangeTextOf(variant.pass_rate_low, variant.pass_rate_high),
				variant.cost,
				variant.signal,
				variant.marked ? "yes" : "no",
			]),
		),
		...tableOf(
			{ title: "Reasons", headList: ["Arm", "Model", "Code", "Count"] },
			input.variant.flatMap((variant) =>
				Object.entries(variant.reason).map(([code, count]) => [
					variant.arm,
					variant.model,
					code,
					count,
				]),
			),
		),
		...tableOf(
			{
				title: "Cells",
				headList: [
					"Arm",
					"Model",
					"Aligned",
					"Weak",
					"Strict",
					"Missed",
					"Unverified",
					"Agreement",
				],
			},
			input.variant.flatMap((variant) =>
				variant.cell === undefined
					? []
					: [
							[
								variant.arm,
								variant.model,
								variant.cell.aligned,
								variant.cell.weak,
								variant.cell.strict,
								variant.cell.missed,
								variant.cell.unverified,
								variant.agreement,
							],
						],
			),
		),
		...tableOf(
			{
				title: "Ratio",
				headList: [
					"Variant",
					"Anchor",
					"Scenarios",
					"Ratio",
					"Range",
					"Lower",
					"Upper",
				],
			},
			input.ratio.map((ratio) => [
				sideTextOf(ratio.variant),
				sideTextOf(ratio.anchor),
				ratio.scenario,
				ratio.ratio,
				rangeTextOf(ratio.low, ratio.high),
				ratio.lower_edge,
				ratio.upper_edge,
			]),
		),
		...tableOf(
			{
				title: "Gain",
				headList: ["Before", "After", "Scenarios", "Gain", "Range", "Word"],
			},
			input.gain.map((gain) => [
				sideTextOf(gain.before),
				sideTextOf(gain.after),
				gain.scenario,
				gain.gain,
				rangeTextOf(gain.low, gain.high),
				gain.word,
			]),
		),
		...tableOf(
			{
				title: "Agreement",
				headList: ["First", "Second", "Scenarios", "Agreement", "Range"],
			},
			input.agreement.map((agreement) => [
				sideTextOf(agreement.first),
				sideTextOf(agreement.second),
				agreement.scenario,
				agreement.agreement,
				rangeTextOf(agreement.low, agreement.high),
			]),
		),
		...tableOf(
			{
				title: "Tasks",
				headList: [
					"Task",
					"Admission",
					"Arm",
					"Model",
					"Passed",
					"Tests passed",
					"Word",
				],
			},
			(input.scenario ?? []).flatMap((scenario) =>
				scenario.variant.map((variant) => [
					scenario.scenario,
					scenario.admission,
					variant.arm,
					variant.model,
					`${variant.count.passed} of ${variant.count.passed + variant.count.failed + variant.count.unpublished}`,
					`${variant.test.passed} of ${variant.test.total}`,
					variant.word,
				]),
			),
		),
	].join("\n");
};

export const printReport = (report: Report): void => {
	process.stdout.write(`${reportTextOf(z.parse(Report, report))}\n`);
};
