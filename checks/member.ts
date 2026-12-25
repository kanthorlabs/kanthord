import type { AnyJsAstNode } from "@biomejs/runtime/plugin";
import { readPlain, unwrap } from "./module-reference.ts";

const waitOwnerList = ["Atomics", "globalThis.Atomics"];

export const isOwner = (node: AnyJsAstNode | undefined, ownerList: string[]) =>
	ownerList.includes(unwrap(node)?.text ?? "");

export const isWaitOwner = (node: AnyJsAstNode | undefined) =>
	isOwner(node, waitOwnerList);

export const readKey = (property: AnyJsAstNode) => {
	if (property.kind === "JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY") {
		return property.identifier?.text;
	}
	if (property.kind !== "JS_OBJECT_BINDING_PATTERN_PROPERTY") return undefined;
	const key = property.member?.text;
	return readPlain(key) ?? key;
};
