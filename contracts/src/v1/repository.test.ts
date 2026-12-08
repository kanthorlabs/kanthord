import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRepository, RepositoryAddressError } from "./repository.ts";

test("happy case: the short SSH form is read as an SSH address", () => {
	assert.deepEqual(parseRepository("git@github.com:user/repo.git#main"), {
		protocol: "ssh",
		user: "git",
		host: "github.com",
		port: "",
		path: "/user/repo.git",
		position: "main",
	});
});

test("edge case: each other accepted form is read into its parts", () => {
	assert.deepEqual(
		parseRepository("ssh://git@github.com/user/repo.git#v1.0.0"),
		{
			protocol: "ssh",
			user: "git",
			host: "github.com",
			port: "",
			path: "/user/repo.git",
			position: "v1.0.0",
		},
	);
	assert.deepEqual(parseRepository("https://github.com/user/repo.git#abc123"), {
		protocol: "https",
		user: "",
		host: "github.com",
		port: "",
		path: "/user/repo.git",
		position: "abc123",
	});
	assert.equal(
		parseRepository("https://github.com:8443/user/repo.git#main").port,
		"8443",
	);
	assert.deepEqual(parseRepository("file:///srv/git/repo.git#feature/x"), {
		protocol: "file",
		user: "",
		host: "",
		port: "",
		path: "/srv/git/repo.git",
		position: "feature/x",
	});
});

test("edge case: a refused address throws an error of its kind with a scoped code", () => {
	assert.throws(
		() => parseRepository("git@github.com:user/repo.git"),
		(error) =>
			error instanceof RepositoryAddressError &&
			error.code === "error.repository.address.missing_position",
	);
});
