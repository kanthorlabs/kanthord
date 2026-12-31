import { z } from "zod";
import { type Refusal, renderFailure } from "../error.ts";
import { type SummaryEntry, summarizeTaskList } from "../task/summary.ts";
import type { Project, ProjectEntry } from "./record.ts";

const urlSchema = z.string().min(1);

const paramsSchema = z.strictObject({
	entryList: z.array(z.custom<ProjectEntry>()),
	json: z.boolean(),
});

type RenderParams = z.infer<typeof paramsSchema>;

type Output = { text: string };

type Shown = { project: Project; summaryList: SummaryEntry[] };

type ShownEntry = Shown | Refusal;

const renderJson = (entry: ShownEntry) => {
	if ("failure" in entry) return JSON.stringify({ error: entry.failure });
	const tasks = entry.summaryList.map((summary) =>
		"failure" in summary ? { error: summary.failure } : summary,
	);
	return JSON.stringify({ ...entry.project, tasks });
};

const renderSummaryText = (summary: SummaryEntry) => {
	if ("failure" in summary) return `  ${renderFailure(summary.failure)}`;
	const { id, name, status } = summary;
	return `  ${name}  ${status}  ${id}`;
};

const renderText = (entry: ShownEntry) => {
	if ("failure" in entry) return renderFailure(entry.failure);
	const { id, name, title, state } = entry.project;
	const head = `${name}  ${state.status}  ${id}  ${title}`;
	return [head, ...entry.summaryList.map(renderSummaryText)].join("\n");
};

export const renderProjectList = async (
	url: string,
	params: RenderParams,
): Promise<Output | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedParams = z.parse(paramsSchema, params);
	const { entryList, json } = checkedParams;
	const holderList = entryList.flatMap((entry) =>
		"failure" in entry
			? []
			: [{ id: entry.project.id, status: entry.project.state.status }],
	);
	const summarized = await summarizeTaskList(checkedUrl, holderList);
	if ("failure" in summarized) return summarized;
	const render = json ? renderJson : renderText;
	const lineList = entryList.map((entry) => {
		if ("failure" in entry) return `${render(entry)}\n`;
		const { project } = entry;
		const summaryList = summarized.summaryListById.get(project.id) ?? [];
		return `${render({ project, summaryList })}\n`;
	});
	return { text: lineList.join("") };
};
