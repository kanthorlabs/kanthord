import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { git } from "./git.ts";
import { makeRemote, requireAtPosition } from "./remote.ts";

const identityList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
];

interface PlaceParams {
	directory: string;
	position: string;
	later: string;
}

class Place implements AsyncDisposable {
	readonly source: string;
	readonly remote: string;
	readonly position: string;
	readonly later: string;
	readonly #directory: string;

	constructor(params: PlaceParams) {
		this.#directory = params.directory;
		this.source = join(params.directory, "source");
		this.remote = join(params.directory, "remote.git");
		this.position = params.position;
		this.later = params.later;
	}

	async [Symbol.asyncDispose](): Promise<void> {
		await rm(this.#directory, { recursive: true, force: true });
	}
}

const commitIn = async (source: string, message: string): Promise<string> => {
	await writeFile(join(source, "file.txt"), `${message}\n`);
	await git(["-C", source, "add", "file.txt"]);
	await git([...identityList, "-C", source, "commit", "-q", "-m", message]);
	return (await git(["-C", source, "rev-parse", "HEAD"])).trim();
};

const placeOf = async (): Promise<Place> => {
	const directory = await mkdtemp(join(tmpdir(), "kanthord-remote-"));
	const source = join(directory, "source");
	await git(["init", "-q", "--initial-branch=main", source]);
	const place = new Place({
		directory,
		position: await commitIn(source, "position"),
		later: await commitIn(source, "later"),
	});
	await makeRemote({
		source,
		position: place.position,
		remote: place.remote,
	});
	return place;
};

test("happy case: a remote that the runner made holds the position and nothing after it", async () => {
	await using place = await placeOf();
	await requireAtPosition(place.remote, place.position);
	const refList = await git([
		"-C",
		place.remote,
		"for-each-ref",
		"--format=%(refname) %(objectname)",
	]);
	assert.equal(refList.trim(), `refs/heads/main ${place.position}`);
});

test("edge case: a remote with one more branch or one more tag after the position is refused with the ref", async () => {
	await using place = await placeOf();
	const refList = ["refs/heads/later", "refs/tags/v2"];
	for (const ref of refList) {
		await git([
			"-C",
			place.remote,
			"fetch",
			"-q",
			place.source,
			`${place.later}:${ref}`,
		]);
		await assert.rejects(requireAtPosition(place.remote, place.position), {
			message: "error.scenario.remote.ahead",
			detail: { ref: ref },
		});
		await git(["-C", place.remote, "update-ref", "-d", ref]);
	}
});
