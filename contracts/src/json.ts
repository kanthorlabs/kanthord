import { z } from "zod";
import { digit } from "./text.ts";

export interface JsonPlace {
	line: number;
	column: number;
}

type Mode = "value" | "key" | "after" | "done" | "fail";

type Opener = "{" | "[";

const whitespace = " \t\n\r";
const escapeCharacter = '"\\/bfnrt';
const hexCharacter = `${digit}abcdefABCDEF`;
const exponentCharacter = "eE";
const signCharacter = "+-";
const unicodeEscape = "u";
const hexLength = 4;
const firstPrintableCode = 0x20;
const literalList = ["true", "false", "null"];
const closerByOpener: Record<Opener, string> = { "{": "}", "[": "]" };
const lineFeed = "\n";
const carriageReturn = "\r";
const lineBreakList = [`${carriageReturn}${lineFeed}`, carriageReturn];

const isOpener = (character: string): character is Opener =>
	character === "{" || character === "[";

class JsonScanner {
	readonly #text: string;
	readonly #stack: Opener[] = [];
	at = 0;

	constructor(text: string) {
		this.#text = z.parse(z.string(), text);
	}

	scan(): void {
		this.#skip();
		let mode: Mode = "value";
		while (mode !== "done" && mode !== "fail") {
			mode = this.#step(mode);
		}
	}

	#step(mode: Mode): Mode {
		if (mode === "key") {
			return this.#key();
		}
		return mode === "after" ? this.#after() : this.#value();
	}

	#peek(): string {
		return this.#text.charAt(this.at);
	}

	#isIn(allowed: string): boolean {
		const character = this.#peek();
		return character !== "" && allowed.includes(character);
	}

	#skip(): void {
		while (this.#isIn(whitespace)) {
			this.at += 1;
		}
	}

	#value(): Mode {
		const character = this.#peek();
		if (isOpener(character)) {
			return this.#open(character);
		}
		return this.#scalar() ? "after" : "fail";
	}

	#open(opener: Opener): Mode {
		this.#stack.push(opener);
		this.at += 1;
		this.#skip();
		if (this.#peek() === closerByOpener[opener]) {
			this.at += 1;
			this.#stack.pop();
			return "after";
		}
		return opener === "{" ? "key" : "value";
	}

	#after(): Mode {
		this.#skip();
		const top = this.#stack.at(-1);
		if (top === undefined) {
			return this.at === this.#text.length ? "done" : "fail";
		}
		if (this.#peek() === ",") {
			this.at += 1;
			this.#skip();
			return top === "{" ? "key" : "value";
		}
		if (this.#peek() !== closerByOpener[top]) {
			return "fail";
		}
		this.at += 1;
		this.#stack.pop();
		return "after";
	}

	#key(): Mode {
		if (this.#peek() !== '"' || !this.#string()) {
			return "fail";
		}
		this.#skip();
		if (this.#peek() !== ":") {
			return "fail";
		}
		this.at += 1;
		this.#skip();
		return "value";
	}

	#scalar(): boolean {
		const character = this.#peek();
		if (character === '"') {
			return this.#string();
		}
		if (character === "-" || this.#isIn(digit)) {
			return this.#number();
		}
		return this.#literal();
	}

	#literal(): boolean {
		const character = this.#peek();
		const word = literalList.find((item) => item.startsWith(character));
		if (character === "" || word === undefined) {
			return false;
		}
		for (const expected of word) {
			if (this.#peek() !== expected) {
				return false;
			}
			this.at += 1;
		}
		return true;
	}

	#string(): boolean {
		this.at += 1;
		for (;;) {
			const character = this.#peek();
			if (character === "" || character.charCodeAt(0) < firstPrintableCode) {
				return false;
			}
			if (character === '"') {
				this.at += 1;
				return true;
			}
			if (character === "\\" && !this.#escape()) {
				return false;
			}
			if (character !== "\\") {
				this.at += 1;
			}
		}
	}

	#escape(): boolean {
		this.at += 1;
		if (this.#peek() === unicodeEscape) {
			return this.#hex();
		}
		if (!this.#isIn(escapeCharacter)) {
			return false;
		}
		this.at += 1;
		return true;
	}

	#hex(): boolean {
		this.at += 1;
		for (let count = 0; count < hexLength; count += 1) {
			if (!this.#isIn(hexCharacter)) {
				return false;
			}
			this.at += 1;
		}
		return true;
	}

	#number(): boolean {
		if (this.#peek() === "-") {
			this.at += 1;
		}
		return this.#integer() && this.#fraction() && this.#exponent();
	}

	#integer(): boolean {
		if (this.#peek() === "0") {
			this.at += 1;
			return true;
		}
		return this.#digitList();
	}

	#fraction(): boolean {
		if (this.#peek() !== ".") {
			return true;
		}
		this.at += 1;
		return this.#digitList();
	}

	#exponent(): boolean {
		if (!this.#isIn(exponentCharacter)) {
			return true;
		}
		this.at += 1;
		if (this.#isIn(signCharacter)) {
			this.at += 1;
		}
		return this.#digitList();
	}

	#digitList(): boolean {
		const start = this.at;
		while (this.#isIn(digit)) {
			this.at += 1;
		}
		return this.at > start;
	}
}

export const jsonPlaceOf = (text: string): JsonPlace => {
	const input = z.parse(z.string(), text);
	const scanner = new JsonScanner(input);
	scanner.scan();
	const before = lineBreakList.reduce(
		(part, lineBreak) => part.replaceAll(lineBreak, lineFeed),
		input.slice(0, scanner.at),
	);
	const lineStart = before.lastIndexOf(lineFeed) + 1;
	return {
		line: before.split(lineFeed).length,
		column: before.length - lineStart + 1,
	};
};
