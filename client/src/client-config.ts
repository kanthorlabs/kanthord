import { lstat, mkdir, readFile, readlink, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	type ClientConfig,
	ClientError,
	ClientErrorCode,
	parseClientConfig,
} from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { reasonOf } from "./directory-file.ts";

export interface ClientPath {
	directory: string;
	root: string;
}

export interface LoadedClient {
	config: ClientConfig;
	path: ClientPath;
}

const parentStep = "..";
const linkLimit = 40;

const configMissingOf = (file: string, cause: unknown): ClientError =>
	new ClientError(ClientErrorCode.configMissing, {
		cause,
		detail: { file, reason: reasonOf(cause) },
	});

const isEntry = async (path: string): Promise<boolean> => {
	try {
		await lstat(path);
		return true;
	} catch {
		return false;
	}
};

const existingOf = async (path: string): Promise<string> => {
	let existing = path;
	while (!(await isEntry(existing)) && dirname(existing) !== existing) {
		existing = dirname(existing);
	}
	return existing;
};

const realOf = async (path: string): Promise<string | undefined> => {
	try {
		return await realpath(path);
	} catch {
		return undefined;
	}
};

const linkTargetOf = async (path: string): Promise<string | undefined> => {
	try {
		return resolve(await realpath(dirname(path)), await readlink(path));
	} catch {
		return undefined;
	}
};

const canonicalOf = async (path: string): Promise<string> => {
	let current = path;
	for (let count = 0; count < linkLimit; count += 1) {
		const existing = await existingOf(current);
		const rest = relative(existing, current);
		const real = await realOf(existing);
		if (real !== undefined) {
			return join(real, rest);
		}
		const target = await linkTargetOf(existing);
		if (target === undefined) {
			return current;
		}
		current = join(target, rest);
	}
	return current;
};

const isWithin = (inner: string, outer: string): boolean => {
	const step = relative(outer, inner);
	return (
		step !== parentStep &&
		!step.startsWith(`${parentStep}${sep}`) &&
		!isAbsolute(step)
	);
};

const pathListOf = (file: string, config: ClientConfig): ClientPath => {
	const base = dirname(resolve(file));
	return {
		directory: resolve(base, config.directory),
		root: resolve(base, config.mission.root),
	};
};

const requireApart = async (file: string, path: ClientPath): Promise<void> => {
	const directory = await canonicalOf(path.directory);
	const root = await canonicalOf(path.root);
	if (isWithin(directory, root) || isWithin(root, directory)) {
		throw new ClientError(ClientErrorCode.configInvalid, {
			detail: { file, path: ["directory"] },
		});
	}
};

const makeDirectory = async (directory: string): Promise<void> => {
	try {
		await mkdir(directory, { recursive: true });
	} catch (cause) {
		throw new ClientError(ClientErrorCode.directoryInvalid, {
			cause,
			detail: { file: directory, reason: reasonOf(cause) },
		});
	}
};

const readConfig = async (file: string): Promise<ClientConfig> => {
	let text = "";
	try {
		text = await readFile(file, "utf8");
	} catch (cause) {
		throw configMissingOf(file, cause);
	}
	const config = parseClientConfig(text, file);
	await requireApart(file, pathListOf(file, config));
	return config;
};

export const loadClient = async (configFile: string): Promise<LoadedClient> => {
	const file = z.parse(Text, configFile);
	const config = await readConfig(file);
	return { config, path: pathListOf(file, config) };
};

export const makeClientDirectory = (directory: string): Promise<void> =>
	makeDirectory(z.parse(Text, directory));
