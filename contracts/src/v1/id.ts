import { monotonicFactory } from "ulid";
import { z } from "zod";
import { isEvery, Text } from "../text.ts";

const ulidLength = 26;
const ulidAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ulidFirstCharacter = "01234567";
const nextUlid = monotonicFactory();

const isIdOf = (entity: string, text: string): boolean => {
	const ulid = text.slice(entity.length + 1);
	return (
		text.startsWith(`${entity}_`) &&
		ulid.length === ulidLength &&
		ulidFirstCharacter.includes(ulid.charAt(0)) &&
		isEvery(ulid, ulidAlphabet)
	);
};

export const idOf = (name: string) => {
	const entity = z.parse(Text, name);
	return z
		.string()
		.trim()
		.refine((text) => isIdOf(entity, text), "malformed_pattern")
		.meta({ entity });
};

export const newId = (entity: string): string =>
	`${z.parse(Text, entity)}_${nextUlid()}`;
