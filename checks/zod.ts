import type { AnyJsAstNode } from "@biomejs/runtime/plugin";

export const isZod = (declaration: AnyJsAstNode | undefined) => {
	const specifier = declaration?.parent;
	const isExportOfZ =
		specifier?.kind === "JS_DEFAULT_IMPORT_SPECIFIER" ||
		specifier?.kind === "JS_NAMESPACE_IMPORT_SPECIFIER" ||
		(specifier?.kind === "JS_SHORTHAND_NAMED_IMPORT_SPECIFIER" &&
			declaration?.text === "z") ||
		(specifier?.kind === "JS_NAMED_IMPORT_SPECIFIER" &&
			specifier.name?.text === "z");
	return (
		isExportOfZ &&
		specifier
			.ancestors()
			.some(
				(ancestor) =>
					"source" in ancestor &&
					ancestor.source?.kind === "JS_MODULE_SOURCE" &&
					ancestor.source.valueToken?.slice(1, -1) === "zod",
			)
	);
};
