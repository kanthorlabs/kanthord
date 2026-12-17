import { z } from "zod";
import { KanthordError } from "../error.ts";
import { hasControlCharacter, hasWhitespace, Text } from "../text.ts";
import { type ReasonOf, reasonIssueListOf, trimmed } from "./reason.ts";
import { authorityOf } from "./url.ts";

export interface Repository {
	protocol: string;
	user: string;
	host: string;
	port: string;
	path: string;
	position: string;
}

export class RepositoryAddressError extends KanthordError {}

export class RepositoryError extends KanthordError {}

export const RepositoryErrorCode = {
	protocolRefused: "error.repository.protocol.refused",
	bindingMissing: "error.repository.binding.missing",
	fetchFailed: "error.repository.fetch.failed",
	positionMissing: "error.repository.position.missing",
	cloneFailed: "error.repository.clone.failed",
	headMismatch: "error.repository.head.mismatch",
	branchAnnotationMissing: "error.repository.branch.annotation_missing",
	branchMalformed: "error.repository.branch.malformed",
	bundleFailed: "error.repository.bundle.failed",
	bundleInvalid: "error.repository.bundle.invalid",
	secretFound: "error.repository.secret.found",
	authorUnexpected: "error.repository.author.unexpected",
	pushFailed: "error.repository.push.failed",
} as const;
export type RepositoryErrorCode =
	(typeof RepositoryErrorCode)[keyof typeof RepositoryErrorCode];

const scope = "error.repository.address";
const protocolList = ["ssh:", "https:", "file:"];
const forbiddenInPosition = ["..", "@{", "~", "^", ":", "?", "*", "[", "\\"];
const authoritySeparator = "://";
const helperSeparator = "::";
const positionSeparator = "#";

const fail = (reason: string): never => {
	throw new RepositoryAddressError(`${scope}.${reason}`);
};

const isShortForm = (address: string): boolean => {
	const colon = address.indexOf(":");
	return (
		!address.includes(authoritySeparator) &&
		colon > 0 &&
		!address.slice(0, colon).includes("/")
	);
};

const toUrl = (address: string): URL => {
	const colon = address.indexOf(":");
	const text = isShortForm(address)
		? `ssh://${address.slice(0, colon)}/${address.slice(colon + 1)}`
		: address;
	return URL.canParse(text) ? new URL(text) : fail("malformed");
};

const rawAuthorityOf = (address: string): string =>
	isShortForm(address)
		? address.slice(0, address.indexOf(":"))
		: authorityOf(address);

const rawPathOf = (address: string): string => {
	if (isShortForm(address)) {
		return `/${address.slice(address.indexOf(":") + 1)}`;
	}
	const rest = address.slice(
		address.indexOf(authoritySeparator) + authoritySeparator.length,
	);
	const slash = rest.indexOf("/");
	return slash === -1 ? "" : rest.slice(slash);
};

const isPositionPartRefused = (part: string): boolean =>
	part === "" || part.startsWith(".") || part.endsWith(".lock");

const checkPosition = (position: string): void => {
	const isRefused =
		position === "" ||
		hasWhitespace(position) ||
		hasControlCharacter(position) ||
		position.startsWith("-") ||
		position.endsWith(".") ||
		forbiddenInPosition.some((text) => position.includes(text)) ||
		position.split("/").some(isPositionPartRefused);
	if (isRefused) {
		fail("malformed_position");
	}
};

const checkAddress = (address: string): void => {
	const colon = address.indexOf(":");
	const isMalformed =
		address === "" ||
		hasWhitespace(address) ||
		hasControlCharacter(address) ||
		address.startsWith("-") ||
		address.includes("\\");
	if (isMalformed) {
		fail("malformed");
	}
	if (address.includes("?")) {
		fail("query_in_address");
	}
	if (address.slice(colon).startsWith(helperSeparator)) {
		fail("unsupported_protocol");
	}
	const scheme = address.includes(authoritySeparator)
		? address.slice(0, address.indexOf(authoritySeparator))
		: "";
	if (scheme !== scheme.toLowerCase()) {
		fail("malformed");
	}
};

const hasCredential = (url: URL, authority: string): boolean => {
	const at = authority.lastIndexOf("@");
	const userText = authority.slice(0, Math.max(at, 0));
	return (
		url.password !== "" ||
		userText.includes(":") ||
		(url.protocol !== "ssh:" && at !== -1)
	);
};

const checkUrl = (url: URL, address: string): void => {
	const authority = rawAuthorityOf(address);
	const path = rawPathOf(address);
	const partList = path.split("/").slice(1);
	const isFile = url.protocol === "file:";
	if (!protocolList.includes(url.protocol)) {
		fail("unsupported_protocol");
	}
	if (authority.indexOf("@") !== authority.lastIndexOf("@")) {
		fail("malformed");
	}
	if (hasCredential(url, authority)) {
		fail("credential_in_address");
	}
	if (url.search !== "") {
		fail("query_in_address");
	}
	const isHostRefused =
		authority.startsWith("-") ||
		authority.slice(authority.lastIndexOf("@") + 1) !== url.host ||
		url.hostname.startsWith("-") ||
		url.hostname !== url.hostname.toLowerCase() ||
		(isFile ? url.hostname !== "" : url.hostname === "");
	if (isHostRefused) {
		fail("malformed_host");
	}
	const isPathRefused =
		path !== url.pathname ||
		partList.length === 0 ||
		partList.some((part) => part === "" || part === "." || part === "..");
	if (isPathRefused) {
		fail("malformed_path");
	}
};

export const parseRepository = (text: string): Repository => {
	const binding = z.parse(Text, text).trim();
	const hash = binding.indexOf(positionSeparator);
	if (hash === -1) {
		fail("missing_position");
	}
	const address = binding.slice(0, hash);
	const position = binding.slice(hash + 1);
	checkAddress(address);
	checkPosition(position);
	const url = toUrl(address);
	checkUrl(url, address);
	return {
		protocol: url.protocol.slice(0, -1),
		user: url.username,
		host: url.hostname,
		port: url.port,
		path: url.pathname,
		position,
	};
};

const reasonOf = (error: unknown): string => {
	if (!(error instanceof RepositoryAddressError)) {
		throw error;
	}
	return error.code.slice(scope.length + 1);
};

const refusalReasonOf: ReasonOf = (text) => {
	try {
		parseRepository(text);
		return undefined;
	} catch (error) {
		return reasonOf(error);
	}
};

export const RepositoryBinding = trimmed().check((context) => {
	context.issues.push(
		...reasonIssueListOf(context.value, refusalReasonOf(context.value)),
	);
});

const anyPosition = "main";

export const isRepositoryAddress = (text: string): boolean => {
	const input = z.parse(Text, text);
	return (
		input.trim() === input &&
		!input.includes(positionSeparator) &&
		refusalReasonOf(`${input}${positionSeparator}${anyPosition}`) === undefined
	);
};
