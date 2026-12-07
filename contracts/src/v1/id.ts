import { monotonicFactory } from "ulid";
import { z } from "zod";

const ulidPattern = "[0-7][0-9A-HJKMNP-TV-Z]{25}";
const nextUlid = monotonicFactory();

export const idOf = (entity: string) =>
	z.string().regex(new RegExp(`^${entity}_${ulidPattern}$`));

export const newId = (entity: string): string => `${entity}_${nextUlid()}`;
