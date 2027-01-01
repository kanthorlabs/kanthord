import {
	ast,
	defineRule,
	type JsAstToken,
	registerDiagnostic,
	tokenKinds,
} from "@biomejs/runtime/plugin";
import { listElement } from "./syntax.ts";

const acceptedList = ["\\", "n", "r", "t", "0", "'", '"', "`", "$"];

const digitList = [..."0123456789"];

const textKindSet = tokenKinds("JS_STRING_LITERAL", "TEMPLATE_CHUNK");

const unjudgedKindSet = tokenKinds("JS_REGEX_LITERAL", "JS_SHEBANG");

const nameReason = "write the letter in the name, not its escape.";

const textReason =
	"write the character itself, or String.fromCodePoint(27) for one that cannot be typed. The only escapes are \\\\, \\n, \\r, \\t, \\0, \\', \\\", \\` and \\$.";

const isAccepted = (tail: string) =>
	acceptedList.includes(tail.charAt(0)) &&
	!(tail.startsWith("0") && digitList.includes(tail.charAt(1)));

const isRefused = (text: string) =>
	text.split("\\\\").some((part) =>
		part
			.split("\\")
			.slice(1)
			.some((tail) => !isAccepted(tail)),
	);

const findReason = (token: JsAstToken) => {
	if (!token.text.includes("\\") || unjudgedKindSet.has(token))
		return undefined;
	if (!textKindSet.has(token)) return nameReason;
	return isRefused(token.text) ? textReason : undefined;
};

export const hiddenName = defineRule({
	query: ast("JS_MODULE", "JS_SCRIPT", "TS_DECLARATION_MODULE"),
	run(root) {
		if (!root.text.includes("\\")) return;
		for (const element of listElement(root)) {
			if ("childrenWithTokens" in element) continue;
			const reason = findReason(element);
			if (reason === undefined) continue;
			registerDiagnostic(element, "error", `escapes: ${reason}`);
		}
	},
});
