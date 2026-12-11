import { isAbsolute, normalize } from "node:path";
import { z } from "zod";

const nulCharacter = "\0";

const isAbsolutePath = (path: string): boolean =>
	isAbsolute(path) && !path.includes(nulCharacter) && normalize(path) === path;

export const AbsolutePath = z
	.string()
	.refine(isAbsolutePath, { message: "not_absolute" });
