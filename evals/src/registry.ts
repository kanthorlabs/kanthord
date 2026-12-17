import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { Digest, imageReferencePartOf } from "./contract.ts";

const manifestTypeList = [
	"application/vnd.oci.image.index.v1+json",
	"application/vnd.docker.distribution.manifest.list.v2+json",
	"application/vnd.oci.image.manifest.v1+json",
	"application/vnd.docker.distribution.manifest.v2+json",
];
const loopbackHostList = ["localhost", "127.0.0.1"];
const digestHeader = "docker-content-digest";
const challengeHeader = "www-authenticate";
const bearerPrefix = "Bearer ";
const unauthorizedStatus = 401;
const tooManyStatus = 429;
const retryPauseMs = [1000, 2000, 4000, 8000, 16_000, 32_000];
const millisecondPerSecond = 1000;

const TokenAnswer = z.looseObject({
	token: z.string().min(1).optional(),
	access_token: z.string().min(1).optional(),
});

const pauseOf = (answer: Response, fallback: number): number => {
	const second = Number(answer.headers.get("retry-after") ?? "");
	return Number.isFinite(second) && second > 0
		? second * millisecondPerSecond
		: fallback;
};

export class RegistryAnswerError extends Error {}

interface Challenge {
	realm: string;
	service: string | undefined;
}

const schemeOf = (host: string): string =>
	loopbackHostList.includes(host.split(":")[0] ?? "") ? "http" : "https";

const challengeOf = (header: string): Challenge | undefined => {
	if (!header.startsWith(bearerPrefix)) {
		return undefined;
	}
	const valueByKey = new Map<string, string>();
	for (const part of header.slice(bearerPrefix.length).split(",")) {
		const separator = part.indexOf("=");
		const value = part.slice(separator + 1).trim();
		valueByKey.set(
			part.slice(0, separator).trim(),
			value.startsWith('"') ? value.slice(1, -1) : value,
		);
	}
	const realm = valueByKey.get("realm");
	return realm === undefined
		? undefined
		: { realm, service: valueByKey.get("service") };
};

export class Registry {
	readonly #tokenByScope = new Map<string, string>();

	async digestOf(reference: string): Promise<string> {
		const part = imageReferencePartOf(z.parse(z.string(), reference));
		if (part === undefined) {
			throw new RegistryAnswerError("malformed_image_reference");
		}
		const path = part.repository.slice(part.host.length + 1);
		const url = `${schemeOf(part.host)}://${part.host}/v2/${path}/manifests/${part.tag}`;
		const scope = `repository:${path}:pull`;
		const first = await this.#head(url, this.#tokenByScope.get(scope));
		const answer =
			first.status === unauthorizedStatus
				? await this.#head(url, await this.#token(first, scope))
				: first;
		const digest = Digest.safeParse(answer.headers.get(digestHeader));
		if (!answer.ok || !digest.success) {
			throw new RegistryAnswerError(`status ${answer.status}`);
		}
		return digest.data;
	}

	async #head(url: string, token: string | undefined): Promise<Response> {
		const init = {
			method: "HEAD",
			headers: {
				accept: manifestTypeList.join(", "),
				...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
			},
		};
		let answer = await fetch(url, init);
		for (const pause of retryPauseMs) {
			if (answer.status !== tooManyStatus) {
				return answer;
			}
			await sleep(pauseOf(answer, pause));
			answer = await fetch(url, init);
		}
		return answer;
	}

	async #token(answer: Response, scope: string): Promise<string> {
		const challenge = challengeOf(answer.headers.get(challengeHeader) ?? "");
		if (challenge === undefined) {
			throw new RegistryAnswerError("no_challenge");
		}
		const url = new URL(challenge.realm);
		if (challenge.service !== undefined) {
			url.searchParams.set("service", challenge.service);
		}
		url.searchParams.set("scope", scope);
		const tokenAnswer = await fetch(url);
		const parsed = TokenAnswer.safeParse(await tokenAnswer.json());
		const token = parsed.data?.token ?? parsed.data?.access_token;
		if (!tokenAnswer.ok || token === undefined) {
			throw new RegistryAnswerError(`token status ${tokenAnswer.status}`);
		}
		this.#tokenByScope.set(scope, token);
		return token;
	}
}
