import { z } from "zod";

const providerSchema = z.string().min(1);

const modelIdSchema = z.string().min(1);

export type ModelSearch = "found" | "unknown" | "without_login";

export const findModel = async (
	provider: string,
	modelId: string,
): Promise<ModelSearch> => {
	const checkedProvider = z.parse(providerSchema, provider);
	const checkedModelId = z.parse(modelIdSchema, modelId);
	const { ModelRuntime } = await import("@earendil-works/pi-coding-agent");
	const runtime = await ModelRuntime.create();
	const model = runtime.getModel(checkedProvider, checkedModelId);
	if (model === undefined) return "unknown";
	return runtime.hasConfiguredAuth(checkedProvider) ? "found" : "without_login";
};
