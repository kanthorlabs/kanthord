import {
	access,
	chmod,
	cp,
	mkdir,
	readdir,
	rm,
	utimes,
} from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

const pathSchema = z.string().min(1);

const modeSchema = z.int().min(0).max(0o7777);

const timeSchema = z.number().min(0);

export const hasPath = async (path: string) => {
	const checkedPath = z.parse(pathSchema, path);
	return access(checkedPath).then(
		() => true,
		() => false,
	);
};

export const listEntry = async (folder: string) => {
	const checkedFolder = z.parse(pathSchema, folder);
	const entryList = await readdir(checkedFolder);
	return entryList.sort();
};

const listFileEntry = async (folder: string) => {
	const entryList = await readdir(folder, {
		recursive: true,
		withFileTypes: true,
	});
	return entryList.filter((entry) => entry.isFile());
};

export const listFileBelow = async (folder: string) => {
	const checkedFolder = z.parse(pathSchema, folder);
	const entryList = await listFileEntry(checkedFolder);
	return entryList.map((entry) => entry.name);
};

export const listPathBelow = async (folder: string) => {
	const checkedFolder = z.parse(pathSchema, folder);
	const entryList = await listFileEntry(checkedFolder);
	return entryList.map((entry) => join(entry.parentPath, entry.name));
};

export const makeFolder = async (path: string) => {
	const checkedPath = z.parse(pathSchema, path);
	await mkdir(checkedPath, { recursive: true });
};

export const copyFolder = async (from: string, to: string) => {
	const checkedFrom = z.parse(pathSchema, from);
	const checkedTo = z.parse(pathSchema, to);
	await cp(checkedFrom, checkedTo, { recursive: true });
	return checkedTo;
};

export const removePath = async (path: string) => {
	const checkedPath = z.parse(pathSchema, path);
	await rm(checkedPath, { recursive: true });
};

export const setMode = async (path: string, mode: number) => {
	const checkedPath = z.parse(pathSchema, path);
	const checkedMode = z.parse(modeSchema, mode);
	await chmod(checkedPath, checkedMode);
};

export const setTime = async (path: string, time: number) => {
	const checkedPath = z.parse(pathSchema, path);
	const checkedTime = z.parse(timeSchema, time);
	await utimes(checkedPath, checkedTime, checkedTime);
};
