import { z } from "zod";
import { keySchema } from "../key.ts";
import { stateSchema as projectStateSchema } from "../project/record.ts";
import { stateSchema, type TaskState } from "./record.ts";

const dependencySchema = z.strictObject({
	name: keySchema,
	status: stateSchema.shape.status,
});

export const circumstanceSchema = z.strictObject({
	project_status: projectStateSchema.shape.status,
	dependencyList: z.array(dependencySchema),
	now: z.number(),
});

type Circumstance = z.infer<typeof circumstanceSchema>;

type ProjectStopped = { reason: "project_stopped" };

type DependencyUnfinished = {
	reason: "dependency_unfinished";
	dependency: string;
	status: TaskState["status"];
};

type AvailableAtAhead = {
	reason: "available_at_ahead";
	available_at: number;
};

export type Waiting = ProjectStopped | DependencyUnfinished | AvailableAtAhead;

export const listWaiting = (
	state: TaskState,
	circumstance: Circumstance,
): Waiting[] => {
	const checkedState = z.parse(stateSchema, state);
	const checkedCircumstance = z.parse(circumstanceSchema, circumstance);
	const { status, available_at } = checkedState;
	if (status !== "pending") return [];
	const { project_status, dependencyList, now } = checkedCircumstance;
	const projectList: Waiting[] =
		project_status === "started" ? [] : [{ reason: "project_stopped" }];
	const unfinishedList: Waiting[] = dependencyList
		.filter((dependency) => dependency.status !== "completed")
		.map((dependency) => ({
			reason: "dependency_unfinished",
			dependency: dependency.name,
			status: dependency.status,
		}));
	const aheadList: Waiting[] =
		available_at > now ? [{ reason: "available_at_ahead", available_at }] : [];
	return [...projectList, ...unfinishedList, ...aheadList];
};
