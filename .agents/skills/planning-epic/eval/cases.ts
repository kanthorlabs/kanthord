import type { Case } from "./case.ts";
import { heldOutCaseList } from "./cases-held-out.ts";
import { planningCaseList } from "./cases-planning.ts";
import { roadmapCaseList } from "./cases-roadmap.ts";

export type { Case };

export const caseList: Case[] = [
	...planningCaseList,
	...heldOutCaseList,
	...roadmapCaseList,
];
