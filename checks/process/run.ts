import { spawn } from "node:child_process";

type Step = { program: string; argumentList: string[] };

const stepList: Step[] = [
	{ program: "tsc", argumentList: [] },
	{ program: "biome", argumentList: ["ci", "--error-on-warnings", "."] },
	{ program: "node", argumentList: ["checks/home-path.ts"] },
	{ program: "node", argumentList: ["checks/boundaries-folder.ts"] },
	{ program: "node", argumentList: ["checks/ci.ts"] },
	{ program: "node", argumentList: ["checks/suppressions.ts"] },
	{ program: "node", argumentList: ["checks/file-size.ts"] },
	{ program: "node", argumentList: ["checks/test-place.ts"] },
	{ program: "node", argumentList: ["checks/skill-measure.ts"] },
];

const runStep = async (step: Step) => {
	const child = spawn(step.program, step.argumentList, {
		stdio: ["ignore", "pipe", "pipe"],
	});
	const chunkList: Buffer[] = [];
	child.stdout.on("data", (chunk) => chunkList.push(chunk));
	child.stderr.on("data", (chunk) => chunkList.push(chunk));
	child.on("error", (error) =>
		chunkList.push(Buffer.from(`${error.message}\n`)),
	);
	const exitCode = await new Promise((done) => child.on("close", done));
	return { step, exitCode, output: Buffer.concat(chunkList) };
};

const outcomeList = await Promise.all(stepList.map(runStep));

for (const { step, exitCode, output } of outcomeList) {
	const verdict = exitCode === 0 ? "passed" : "failed";
	const command = [step.program, ...step.argumentList].join(" ");
	process.stdout.write(`== ${command}: ${verdict}\n`);
	process.stdout.write(output);
}
process.exitCode = outcomeList.every((outcome) => outcome.exitCode === 0)
	? 0
	: 1;
