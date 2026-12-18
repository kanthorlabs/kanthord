import {
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";

export interface RacePodman {
	seen: string;
	env: NodeJS.ProcessEnv;
}

export const layerRaceLine =
	"Error: checking if cached image exists from a previous build: getting top layer info: layer not known";

const racedFile = "raced";

const racePodmanScript = [
	"#!/bin/sh",
	'if [ "$1" = build ]; then',
	"\tkey=$(printf '%s\\n' \"$@\" | cksum | cut -d' ' -f1)",
	'\tif [ "$FAKE_PODMAN_RACE" = always ] || mkdir "$FAKE_PODMAN_SEEN/$key" 2>/dev/null; then',
	`\t\tprintf 'build\\n' >> "$FAKE_PODMAN_SEEN/${racedFile}"`,
	`\t\techo "${layerRaceLine}" >&2`,
	"\t\texit 125",
	"\tfi",
	"fi",
	'PATH="$FAKE_PODMAN_PATH" exec podman "$@"',
	"",
].join("\n");

export const racePodmanOf = (directory: string): RacePodman => {
	const bin = join(directory, "race-podman-bin");
	const seen = join(directory, "race-podman-seen");
	mkdirSync(bin, { recursive: true });
	mkdirSync(seen, { recursive: true });
	writeFileSync(join(bin, "podman"), racePodmanScript);
	chmodSync(join(bin, "podman"), 0o755);
	return {
		seen,
		env: {
			PATH: `${bin}${delimiter}${process.env.PATH}`,
			FAKE_PODMAN_PATH: process.env.PATH ?? "",
			FAKE_PODMAN_SEEN: seen,
		},
	};
};

export const racedCountOf = (race: RacePodman): number =>
	existsSync(join(race.seen, racedFile))
		? readFileSync(join(race.seen, racedFile), "utf8")
				.split("\n")
				.filter((line) => line !== "").length
		: 0;
