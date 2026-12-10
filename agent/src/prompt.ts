import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
	type AgentSession,
	type AgentSessionEvent,
	createAgentSession,
	createCodemodeExtension,
	DefaultResourceLoader,
	ModelRuntime,
	SessionManager,
	SettingsManager,
} from "@earendil-works/pi-coding-agent";
import {
	AgentError,
	ErrorCode,
	stateDirectoryPrefix,
} from "@kanthord/contracts/src/v1/agent.ts";
import { secretGuard } from "./extension/secret-guard.ts";
import type { SessionInput } from "./input.ts";
import { SessionStatus, writeText } from "./output.ts";
import { trace } from "./trace.ts";

type ContextFileList = Parameters<
	NonNullable<
		ConstructorParameters<
			typeof DefaultResourceLoader
		>[0]["agentsFilesOverride"]
	>
>[0];

interface PromptState {
	session: AgentSession | undefined;
	isStopRequested: boolean;
	printing: Promise<void>;
}

interface MessageUpdateKind {
	type: "message_update";
}

type MessageUpdate = Extract<AgentSessionEvent, MessageUpdateKind>;

type AssistantEvent = MessageUpdate["assistantMessageEvent"];

const containerFile = "/run/.containerenv";
const offlineVariable = "PI_OFFLINE";
const toolList = ["read", "bash", "edit", "write", "codemode"];
const settledReason = "stop";
const abortedReason = "aborted";

const promptState: PromptState = {
	session: undefined,
	isStopRequested: false,
	printing: Promise.resolve(),
};

const print = (value: unknown): void => {
	const line = JSON.stringify(value);
	promptState.printing = promptState.printing.then(() =>
		writeText(process.stdout, line),
	);
};

const toolCallOf = (event: AssistantEvent): Record<string, string> => {
	const block =
		event.type === "toolcall_start"
			? event.partial.content[event.contentIndex]
			: undefined;
	return block?.type === "toolCall"
		? { id: block.id, toolName: block.name }
		: {};
};

const jsonAssistantEventOf = (event: AssistantEvent): unknown => {
	if (!("partial" in event)) {
		return event;
	}
	const { partial: _, ...delta } = event;
	return { ...delta, ...toolCallOf(event) };
};

const jsonEventOf = (event: AgentSessionEvent): unknown =>
	event.type === "message_update"
		? {
				type: event.type,
				usage: "usage" in event.message ? event.message.usage : undefined,
				assistantMessageEvent: jsonAssistantEventOf(
					event.assistantMessageEvent,
				),
			}
		: event;

const listen = (session: AgentSession): void => {
	const header = session.sessionManager.getHeader();
	if (header !== null) {
		print(header);
	}
	session.subscribe((event) => print(jsonEventOf(event)));
	session.agent.subscribe(() => promptState.printing);
};

const requestStop = (): void => {
	trace("session.sigterm");
	promptState.isStopRequested = true;
	void promptState.session?.abort();
};

const requireContainer = (): void => {
	if (!existsSync(containerFile)) {
		throw new AgentError(ErrorCode.containerRequired);
	}
};

const contextKey = "agentsFiles";

const ownContextFileOf = (
	base: ContextFileList,
	directory: string,
): ContextFileList => ({
	[contextKey]: base[contextKey].filter(
		(file) => dirname(resolve(file.path)) === directory,
	),
});

const stopped = (): AgentError => new AgentError(ErrorCode.promptStopped);

const openSession = async (input: SessionInput): Promise<AgentSession> => {
	const directory = resolve(input.directory);
	const state = mkdtempSync(join(tmpdir(), stateDirectoryPrefix));
	const modelRuntime = await ModelRuntime.create({
		authPath: join(state, "auth.json"),
		modelsPath: resolve(input.modelFile),
		allowModelNetwork: false,
	});
	const model = modelRuntime.getModel(input.model.provider, input.model.id);
	if (model === undefined) {
		throw new AgentError(ErrorCode.modelUnknown, {
			detail: {
				model: `${input.model.provider}/${input.model.id}`,
				reason: modelRuntime.getError() ?? "",
			},
		});
	}
	const setting = SettingsManager.inMemory({
		compaction: { enabled: false },
		retry: { enabled: false },
	});
	const resourceLoader = new DefaultResourceLoader({
		cwd: directory,
		agentDir: state,
		settingsManager: setting,
		noExtensions: true,
		extensionFactories: [
			createCodemodeExtension({ mode: "on", models: true }),
			secretGuard,
		],
		noSkills: true,
		noPromptTemplates: true,
		noThemes: true,
		agentsFilesOverride: (base) => ownContextFileOf(base, directory),
		systemPromptOverride: () => undefined,
		appendSystemPromptOverride: () => [],
	});
	await resourceLoader.reload();
	const { session } = await createAgentSession({
		cwd: directory,
		agentDir: state,
		model,
		thinkingLevel: "off",
		tools: toolList,
		modelRuntime,
		resourceLoader,
		settingsManager: setting,
		sessionManager: SessionManager.create(directory, resolve(input.session)),
	});
	return session;
};

const settle = async (session: AgentSession, prompt: string): Promise<void> => {
	if (promptState.isStopRequested) {
		throw stopped();
	}
	await session.prompt(prompt);
	const last = session.messages.at(-1);
	const reason =
		last !== undefined && "stopReason" in last ? last.stopReason : undefined;
	if (reason === abortedReason) {
		throw stopped();
	}
	if (reason !== settledReason) {
		throw new AgentError(ErrorCode.promptFailed, {
			detail: {
				reason: reason ?? "",
				message:
					last !== undefined && "errorMessage" in last
						? (last.errorMessage ?? "")
						: "",
			},
		});
	}
};

export const failed = (cause: unknown): AgentError =>
	cause instanceof AgentError
		? cause
		: new AgentError(ErrorCode.promptFailed, {
				cause,
				detail: { message: cause instanceof Error ? cause.message : "" },
			});

export const runPrompt = async (input: SessionInput): Promise<number> => {
	requireContainer();
	process.env[offlineVariable] ??= "1";
	process.on("SIGTERM", requestStop);
	process.on("SIGINT", requestStop);
	try {
		const session = await openSession(input);
		promptState.session = session;
		listen(session);
		await settle(session, input.prompt);
		session.dispose();
		return SessionStatus.settled;
	} catch (cause) {
		promptState.session?.dispose();
		throw failed(cause);
	} finally {
		await promptState.printing;
	}
};
