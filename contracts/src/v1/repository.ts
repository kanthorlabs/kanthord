import { z } from "zod";
import { KanthordError } from "../error.ts";
import { hasWhitespace } from "../text.ts";

export interface Repository {
	protocol: string;
	user: string;
	host: string;
	path: string;
	position: string;
}

export class RepositoryAddressError extends KanthordError {}

const scope = "error.repository.address";
const protocolList = ["ssh:", "https:", "file:"];
const forbiddenInPosition = ["..", "@{", "~", "^", ":", "?", "*", "[", "\\"];

const fail = (reason: string): never => {
	throw new RepositoryAddressError(`${scope}.${reason}`);
};

const toUrl = (address: string): URL => {
	const colon = address.indexOf(":");
	const isShortForm =
		!address.includes("://") &&
		colon > 0 &&
		!address.slice(0, colon).includes("/");
	const text = isShortForm
		? `ssh://${address.slice(0, colon)}/${address.slice(colon + 1)}`
		: address;
	return URL.canParse(text) ? new URL(text) : fail("malformed");
};

const checkPosition = (position: string): void => {
	const isRefused =
		position === "" ||
		hasWhitespace(position) ||
		position.startsWith("-") ||
		position.startsWith("/") ||
		position.endsWith("/") ||
		position.endsWith(".") ||
		position.endsWith(".lock") ||
		forbiddenInPosition.some((text) => position.includes(text));
	if (isRefused) {
		fail("malformed_position");
	}
};

const checkUrl = (url: URL): void => {
	const partList = url.pathname.split("/").slice(1);
	const isFile = url.protocol === "file:";
	if (!protocolList.includes(url.protocol)) {
		fail("unsupported_protocol");
	}
	if (url.password !== "" || (url.protocol !== "ssh:" && url.username !== "")) {
		fail("credential_in_address");
	}
	if (url.search !== "") {
		fail("query_in_address");
	}
	if (isFile ? url.hostname !== "" : url.hostname === "") {
		fail("malformed_host");
	}
	const isPathRefused =
		partList.length === 0 ||
		partList.some((part) => part === "" || part === "." || part === "..");
	if (isPathRefused) {
		fail("malformed_path");
	}
};

export const parseRepository = (text: string): Repository => {
	const hash = text.indexOf("#");
	if (hash === -1) {
		fail("missing_position");
	}
	const address = text.slice(0, hash);
	const position = text.slice(hash + 1);
	if (address === "" || hasWhitespace(address) || address.startsWith("-")) {
		fail("malformed");
	}
	checkPosition(position);
	const url = toUrl(address);
	checkUrl(url);
	return {
		protocol: url.protocol.slice(0, -1),
		user: url.username,
		host: url.hostname,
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

const refusalReasonOf = (text: string): string | undefined => {
	try {
		parseRepository(text);
		return undefined;
	} catch (error) {
		return reasonOf(error);
	}
};

export const RepositoryBinding = z.string().check((context) => {
	const reason = refusalReasonOf(context.value);
	if (reason === undefined) {
		return;
	}
	context.issues.push({
		code: "custom",
		message: reason,
		input: context.value,
	});
});
