import type { Case } from "../../../eval/case.ts";
import { heldOutCaseList } from "./cases-held-out.ts";
import { planningCaseList } from "./cases-planning.ts";
import { roadmapCaseList } from "./cases-roadmap.ts";

export const caseList: Case[] = [
	...planningCaseList,
	...heldOutCaseList,
	...roadmapCaseList,
];
