import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRepository, RepositoryAddressError } from "./repository.ts";

const reasonOf = (text: string): string => {
	try {
		parseRepository(text);
		return "";
	} catch (error) {
		assert.ok(error instanceof RepositoryAddressError);
		return error.code;
	}
};

test("the short SSH form is read as an SSH address", () => {
	assert.deepEqual(parseRepository("git@github.com:user/repo.git#main"), {
		protocol: "ssh",
		user: "git",
		host: "github.com",
		path: "/user/repo.git",
		position: "main",
	});
});

test("each accepted form is read into its parts", () => {
	assert.deepEqual(
		parseRepository("ssh://git@github.com/user/repo.git#v1.0.0"),
		{
			protocol: "ssh",
			user: "git",
			host: "github.com",
			path: "/user/repo.git",
			position: "v1.0.0",
		},
	);
	assert.deepEqual(parseRepository("https://github.com/user/repo.git#abc123"), {
		protocol: "https",
		user: "",
		host: "github.com",
		path: "/user/repo.git",
		position: "abc123",
	});
	assert.deepEqual(parseRepository("file:///srv/git/repo.git#feature/x"), {
		protocol: "file",
		user: "",
		host: "",
		path: "/srv/git/repo.git",
		position: "feature/x",
	});
});

test("an address without a position is refused", () => {
	const code = "error.repository.address.missing_position";
	assert.equal(reasonOf("git@github.com:user/repo.git"), code);
});

test("a protocol outside ssh, https and file is refused", () => {
	const code = "error.repository.address.unsupported_protocol";
	assert.equal(reasonOf("http://github.com/user/repo.git#main"), code);
	assert.equal(reasonOf("git://github.com/user/repo.git#main"), code);
	assert.equal(
		reasonOf("ext::sh -c id#main"),
		"error.repository.address.malformed",
	);
});

test("a credential in an address is refused", () => {
	const code = "error.repository.address.credential_in_address";
	assert.equal(reasonOf("https://user:secret@github.com/u/r.git#main"), code);
	assert.equal(reasonOf("https://token@github.com/u/r.git#main"), code);
	assert.equal(reasonOf("ssh://git:secret@github.com/u/r.git#main"), code);
});

test("a query, a missing host and a broken path are refused", () => {
	assert.equal(
		reasonOf("https://github.com/u/r.git?x=1#main"),
		"error.repository.address.query_in_address",
	);
	assert.equal(
		reasonOf("file://host/srv/repo.git#main"),
		"error.repository.address.malformed_host",
	);
	assert.equal(
		reasonOf("https://github.com/#main"),
		"error.repository.address.malformed_path",
	);
	assert.equal(
		reasonOf("git@github.com:#main"),
		"error.repository.address.malformed_path",
	);
});

test("an address that Git can read as an option is refused", () => {
	const code = "error.repository.address.malformed";
	assert.equal(reasonOf("--upload-pack=touch /tmp/x#main"), code);
	assert.equal(reasonOf("-oProxyCommand=id:repo#main"), code);
});

test("a position that Git refuses or reads as an option is refused", () => {
	const code = "error.repository.address.malformed_position";
	for (const position of [
		"",
		"-main",
		"a..b",
		"a b",
		"a~1",
		"a^",
		"a:b",
		"x.lock",
		"a/",
	]) {
		assert.equal(
			reasonOf(`git@github.com:u/r.git#${position}`),
			code,
			position,
		);
	}
});
