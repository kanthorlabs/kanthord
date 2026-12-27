import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import type { Failure, Refusal } from "../error.ts";
import { readProperty } from "../property.ts";

// allow-regex: a key is lowercase letters and digits with single hyphens between them
const keyForm = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const isDecodable = (url: string) => {
	try {
		return isAbsolute(fileURLToPath(url));
	} catch {
		return false;
	}
};

const isStoreUrl = (text: string) =>
	text.startsWith("file:///") &&
	!text.includes("?") &&
	!text.includes("#") &&
	isDecodable(text);

const fileSchema = z.string().min(1).optional();

const objectSchema = z.record(z.string(), z.unknown());

const configSchema = z.strictObject({
	version: z.literal(1),
	store: z.string().refine(isStoreUrl).optional(),
	worker: z
		.strictObject({
			name: z.string().regex(keyForm),
			labels: z.record(z.string(), z.string()).default({}),
			parallel: z.int().min(1).default(1),
		})
		.optional(),
});

const messageByCode = {
	"error.config.file.missing": "The config file does not exist.",
	"error.config.file.unreadable":
		"The config file cannot be read, or it is not a JSON object.",
} as const;

type FileCode = keyof typeof messageByCode;

type FileConfig = z.infer<typeof configSchema>;

type StoreAddress = { store: string };

type Loaded = { config: Omit<FileConfig, "store"> & StoreAddress };

const readBase = (variable: string, fallback: string) => {
	const value = process.env[variable];
	return value !== undefined && isAbsolute(value)
		? value
		: join(homedir(), fallback);
};

const locateFile = (file: string | undefined) =>
	resolve(
		file ??
			join(readBase("XDG_CONFIG_HOME", ".config"), "kanthord", "config.json"),
	);

const locateStore = () =>
	pathToFileURL(resolve(readBase("XDG_DATA_HOME", ".local/share"), "kanthord"))
		.href;

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const refuseFile = (code: FileCode, file: string): Refusal => ({
	failure: { code, message: messageByCode[code], detail: { file } },
});

export const readConfig = async (
	file: string | undefined,
): Promise<Loaded | Refusal> => {
	const checkedFile = z.parse(fileSchema, file);
	const location = locateFile(checkedFile);
	const read = await readFile(location, "utf8").then(
		(text) => ({ text }),
		(error: NodeJS.ErrnoException) => ({ reason: error.code }),
	);
	if ("reason" in read) {
		const code =
			read.reason === "ENOENT"
				? "error.config.file.missing"
				: "error.config.file.unreadable";
		return refuseFile(code, location);
	}
	const value = parseJson(read.text);
	if (!objectSchema.safeParse(value).success) {
		return refuseFile("error.config.file.unreadable", location);
	}
	const parsed = configSchema.safeParse(value);
	if (!parsed.success) {
		const failure: Failure = {
			code: "error.config.file.invalid",
			message: "The config file is invalid.",
			detail: { file: location, property: readProperty(parsed.error) },
		};
		return { failure };
	}
	const store = parsed.data.store ?? locateStore();
	return { config: { ...parsed.data, store } };
};
