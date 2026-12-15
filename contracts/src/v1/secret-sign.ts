import { digit, letter } from "../text.ts";

export interface Place {
	start: number;
	end: number;
}

export const whitespace = " \t\n\v\f\r";
export const lineFeed = "\n";
export const quote = '"';
export const urlMark = "://";
export const hexDigit = `${digit}abcdefABCDEF`;
export const decimalPoint = ".";
export const nameCharacter = `${letter}${digit}_`;
export const keyFence = "-----";
export const keyBegin = `${keyFence}BEGIN `;
