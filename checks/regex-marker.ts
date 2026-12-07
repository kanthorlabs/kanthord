import type { TriviaPiece } from "@biomejs/runtime/plugin";

const marker = "// allow-regex:";
const testFileEnding = ".test.ts";

export const isTestFile = (filePath: string): boolean =>
	filePath.endsWith(testFileEnding);

export const isRegexMarker = (piece: TriviaPiece): boolean =>
	piece.text.startsWith(marker) &&
	piece.text.slice(marker.length).trim() !== "";
