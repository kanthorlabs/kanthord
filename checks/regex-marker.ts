const prefix = "// allow-regex: ";

export const isRegexMarker = (comment: string) =>
	comment.startsWith(prefix) && comment.slice(prefix.length).trim() !== "";
