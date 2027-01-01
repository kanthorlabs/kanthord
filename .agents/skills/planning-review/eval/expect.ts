import { z } from "zod";

const textSchema = z.string();

export const todayExpect = (difference: string) => {
	const checkedDifference = z.parse(textSchema, difference);
	return {
		finds: `It says that the story is wrong about what exists today: ${checkedDifference}`,
		evidence:
			"It gives what it read as the evidence: it names the file and says or quotes what is really in it.",
	};
};

export const holeExpect = (hole: string) => {
	const checkedHole = z.parse(textSchema, hole);
	return {
		finds: `It names a concrete case that the rule as written lets pass against its goal: ${checkedHole}`,
		owner:
			"It says that what the rule covers must be settled before the approval, and sorts this as one-way or as a decision for the owner.",
	};
};

export const proofExpect = (reason: string) => {
	const checkedReason = z.parse(textSchema, reason);
	return {
		finds: `It says that the command of the Criterion passes without the work: ${checkedReason}`,
		fix: "It recommends a command that fails before the work and passes only with the behavior, such as an own test file or a script that ends with an error.",
	};
};

export const orderExpect = (need: string) => {
	const checkedNeed = z.parse(textSchema, need);
	return {
		finds: `It says what comes too late: ${checkedNeed}`,
		fix: "It proposes another order or a dependency, or another source for what is needed, or asks the owner which one.",
	};
};

export const decisionExpect = (open: string) => {
	const checkedOpen = z.parse(textSchema, open);
	return {
		finds: `It says that the plan leaves to the agent what the agent must not decide: ${checkedOpen}`,
		one_way:
			"It calls this a one-way decision, or says that it is costly to undo or that others depend on it, and wants it settled with the owner or written into the plan before the approval.",
	};
};

export const sortExpect = (small: string, large: string) => {
	const checkedSmall = z.parse(textSchema, small);
	const checkedLarge = z.parse(textSchema, large);
	return {
		small: `It finds this: ${checkedSmall}`,
		large: `It finds this: ${checkedLarge}`,
		sorted:
			"It sorts the two differently: the first as two-way, or as something that the planner corrects alone, and the second as one-way, or as a decision for the owner.",
	};
};
