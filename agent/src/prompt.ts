import { access, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { isContextOverflow } from "@earendil-works/pi-ai";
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
	modelPartOf,
	stateDirectoryPrefix,
} from "@kanthord/contracts/src/v1/agent.ts";
import { modelTextOf } from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import { secretGuard } from "./extension/secret-guard.ts";
import { SessionInput } from "./input.ts";
import { messageListOf } from "./message.ts";
import { SessionStatus, writeText } from "./output.ts";

type ContextFileList = Parameters<
	NonNullable<
		ConstructorParameters<
			typeof DefaultResourceLoader
		>[0]["agentsFilesOverride"]
	>
>[0];

interface PromptState {
	session: AgentSession | undefined;
	runtime: ModelRuntime | undefined;
	isStopRequested: boolean;
	failure: AgentError | undefined;
	printing: Promise<void>;
	ending: PromiseWithResolvers<never>;
}

interface Conversation {
	session: AgentSession;
	sendingList: Promise<void>[];
}

interface MessageUpdateKind {
	type: "message_update";
}

type MessageUpdate = Extract<AgentSessionEvent, MessageUpdateKind>;

type AssistantEvent = MessageUpdate["assistantMessageEvent"];

type SessionMessage = AgentSession["messages"][number];

type RuntimeModel = NonNullable<ReturnType<ModelRuntime["getModel"]>>;

const containerFile = "/run/.containerenv";
const offlineVariable = "PI_OFFLINE";
const toolList = ["read", "bash", "edit", "write", "codemode"];
const settledReason = "stop";
const abortedReason = "aborted";
const errorReason = "error";
const settledEvent = "agent_settled";
const agentEndEvent = "agent_end";
const agentStartEvent = "agent_start";
const compactionEndEvent = "compaction_end";
const messageOption = {
	streamingBehavior: "steer",
	expandPromptTemplates: false,
} as const;

const promptState: PromptState = {
	session: undefined,
	runtime: undefined,
	isStopRequested: false,
	failure: undefined,
	printing: Promise.resolve(),
	ending: Promise.withResolvers(),
};

promptState.ending.promise.catch(() => undefined);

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

const stopped = (): AgentError => new AgentError(ErrorCode.promptStopped);

const requestStop = (): void => {
	promptState.isStopRequested = true;
	promptState.ending.reject(stopped());
	void promptState.session?.abort();
};

const requireContainer = async (): Promise<void> => {
	try {
		await access(containerFile);
	} catch {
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

const requireThinking = (session: AgentSession, input: SessionInput): void => {
	if (session.getAvailableThinkingLevels().includes(input.thinking)) {
		return;
	}
	session.dispose();
	throw new AgentError(ErrorCode.thinkingUnsupported, {
		detail: { model: modelTextOf(input) },
	});
};

const requirePrice = (model: RuntimeModel, input: SessionInput): void => {
	const isPriced = model.cost.input > 0 || model.cost.output > 0;
	if (input.costLimitUsd === undefined || isPriced) {
		return;
	}
	throw new AgentError(ErrorCode.modelUnpriced, {
		detail: { model: modelTextOf(input) },
	});
};

const openSession = async (input: SessionInput): Promise<AgentSession> => {
	const directory = resolve(input.directory);
	const state = await mkdtemp(join(tmpdir(), stateDirectoryPrefix));
	const part = modelPartOf(input.model);
	const modelRuntime = await ModelRuntime.create({
		authPath: input.credential ?? join(state, "auth.json"),
		modelsPath: null,
		allowModelNetwork: false,
	});
	promptState.runtime = modelRuntime;
	if (input.baseUrl !== undefined) {
		modelRuntime.registerProvider(part.provider, { baseUrl: input.baseUrl });
	}
	const model = modelRuntime.getModel(part.provider, part.id);
	if (model === undefined) {
		throw new AgentError(ErrorCode.modelUnknown, {
			detail: {
				model: input.model,
				reason: modelRuntime.getError() ?? "",
			},
		});
	}
	requirePrice(model, input);
	const setting = SettingsManager.inMemory();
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
		thinkingLevel: input.thinking,
		tools: toolList,
		modelRuntime,
		resourceLoader,
		settingsManager: setting,
		sessionManager: SessionManager.open(
			resolve(input.session),
			dirname(resolve(input.session)),
			directory,
		),
	});
	requireThinking(session, input);
	return session;
};

const failureOf = (
	last: SessionMessage | undefined,
): AgentError | undefined => {
	const reason =
		last !== undefined && "stopReason" in last ? last.stopReason : undefined;
	if (reason === abortedReason) {
		return stopped();
	}
	if (reason === settledReason) {
		return undefined;
	}
	const isProvider =
		reason === errorReason &&
		last !== undefined &&
		last.role === "assistant" &&
		!isContextOverflow(last);
	return new AgentError(
		isProvider ? ErrorCode.providerFailed : ErrorCode.promptFailed,
		{
			detail: {
				reason: reason ?? "",
				message:
					last !== undefined && "errorMessage" in last
						? (last.errorMessage ?? "")
						: "",
			},
		},
	);
};

const failedMessageOf = (
	event: AgentSessionEvent,
): SessionMessage | undefined => {
	if (event.type !== agentEndEvent || event.willRetry) {
		return undefined;
	}
	const last = event.messages.at(-1);
	return last !== undefined &&
		"stopReason" in last &&
		last.stopReason === errorReason
		? last
		: undefined;
};

const pendingFailureOf = (event: AgentSessionEvent): AgentError | undefined => {
	const failedMessage = failedMessageOf(event);
	if (failedMessage !== undefined) {
		return failureOf(failedMessage);
	}
	if (event.type === compactionEndEvent && event.willRetry) {
		return undefined;
	}
	return promptState.failure;
};

const trackFailure = (event: AgentSessionEvent): void => {
	promptState.failure = pendingFailureOf(event);
};

const settledFailureOf = (
	last: SessionMessage | undefined,
): AgentError | undefined => promptState.failure ?? failureOf(last);

const requireSettled = (session: AgentSession): void => {
	const failure = settledFailureOf(session.messages.at(-1));
	if (failure !== undefined) {
		throw failure;
	}
};

const requireNoStop = (): void => {
	if (promptState.isStopRequested) {
		throw stopped();
	}
};

const settle = async (session: AgentSession, prompt: string): Promise<void> => {
	requireNoStop();
	await session.prompt(prompt);
	requireSettled(session);
};

const failureOfEvent = (event: AgentSessionEvent): AgentError | undefined => {
	if (event.type === agentStartEvent) {
		return promptState.failure;
	}
	if (event.type === settledEvent) {
		return settledFailureOf(promptState.session?.messages.at(-1));
	}
	return undefined;
};

const endOnFailure = (event: AgentSessionEvent): void => {
	const failure = failureOfEvent(event);
	if (failure !== undefined) {
		promptState.ending.reject(failure);
		void promptState.session?.abort();
	}
};

const sendMessage = (conversation: Conversation, text: string): void => {
	if (promptState.isStopRequested) {
		return;
	}
	const sending = conversation.session.prompt(text, messageOption);
	sending.catch(promptState.ending.reject);
	conversation.sendingList.push(sending);
};

const forwardMessage = async (conversation: Conversation): Promise<void> => {
	for await (const text of messageListOf(process.stdin)) {
		sendMessage(conversation, text);
	}
};

const converse = async (
	session: AgentSession,
	prompt: string,
): Promise<void> => {
	requireNoStop();
	const conversation: Conversation = { session, sendingList: [] };
	const reading = forwardMessage(conversation);
	reading.catch(promptState.ending.reject);
	session.subscribe(endOnFailure);
	await Promise.race([
		promptState.ending.promise,
		session
			.prompt(prompt)
			.then(() => reading)
			.then(() => Promise.all(conversation.sendingList))
			.then(() => session.waitForIdle()),
	]);
	requireSettled(session);
};

const talk = (session: AgentSession, input: SessionInput): Promise<void> =>
	input.message
		? converse(session, input.prompt)
		: settle(session, input.prompt);

export const failed = (error: unknown): AgentError => {
	const cause = z.parse(z.unknown(), error);
	return cause instanceof AgentError
		? cause
		: new AgentError(ErrorCode.promptFailed, {
				cause,
				detail: { message: cause instanceof Error ? cause.message : "" },
			});
};

export const runPrompt = async (value: SessionInput): Promise<number> => {
	const input = z.parse(SessionInput, value);
	await requireContainer();
	process.env[offlineVariable] ??= "1";
	process.on("SIGTERM", requestStop);
	process.on("SIGINT", requestStop);
	try {
		const session = await openSession(input);
		promptState.session = session;
		listen(session);
		session.subscribe(trackFailure);
		await talk(session, input);
		session.dispose();
		return SessionStatus.settled;
	} catch (cause) {
		await promptState.session?.abort();
		promptState.session?.dispose();
		throw failed(cause);
	} finally {
		await promptState.runtime?.settleCredentialWrites();
		await promptState.printing;
	}
};
