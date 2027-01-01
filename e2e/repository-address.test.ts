import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome } from "./support/home.ts";
import {
	create,
	createInstance,
	hasStore,
	readRefusal,
} from "./support/remote.ts";

const invalid = {
	code: "error.cli.argument.invalid",
	detail: { argument: "address" },
	status: 2,
};

const assertInvalid = async (address: string) => {
	await using home = await createInstance();

	const output = readRefusal(await create(home.path, ["--", address]), invalid);

	assert.ok(!output.includes("secret"), output);
	assert.equal(await hasStore(home.path), false, address);
};

const assertUnsupported = async (address: string, host: string) => {
	await using home = await createInstance();

	readRefusal(await create(home.path, [address]), {
		code: "error.repository.platform.unsupported",
		detail: { host },
		status: 1,
	});

	assert.equal(await hasStore(home.path), false, address);
};

test("refuses a plain path as an address", async () => {
	await assertInvalid("/srv/git/api.git");
});

test("edge: refuses another scheme and another form", async () => {
	for (const address of [
		"./api",
		"api",
		"github.com/acme/api",
		"github.com:acme/api.git",
		"http://github.com/acme/api.git",
		"git://github.com/acme/api.git",
		"HTTPS://github.com/acme/api.git",
		"ext::sh -c id",
		"ext::git@github.com:acme/api",
		"file:/srv/git/api.git",
	]) {
		await assertInvalid(address);
	}
});

test("edge: refuses a credential and never prints it", async () => {
	for (const address of [
		"https://secret@github.com/acme/api.git",
		"https://user:secret@github.com/acme/api.git",
		"https://:secret@gitlab.com/acme/api.git",
		"ssh://git:secret@github.com/acme/api.git",
		"git:secret@github.com:acme/api.git",
		"git@secret@github.com:acme/api.git",
		"file://user:secret@host/srv/api.git",
	]) {
		await assertInvalid(address);
	}
});

test("edge: refuses a character, a port and a host that no address has", async () => {
	for (const address of [
		"https://github.com/acme/api.git?secret=1",
		"https://github.com/acme/api.git#secret",
		"https://github.com:443/acme/api.git",
		"ssh://git@github.com:22/acme/api.git",
		"https://github.com/acme/a pi.git",
		"https://github.com/acme/api.git\n",
		"git@github.com:acme/a\tpi.git",
		"git@github.com:acme\\api.git",
		"-oProxyCommand=id",
		"git@-oProxyCommand=id:acme/api",
		"ssh://git@-host/acme/api",
		"git@GitHub.com:acme/api.git",
		"https://GITHUB.com/acme/api.git",
		"git@evil.com%2F.github.com:acme/api",
		"ssh://git@evil.com%2F.github.com/acme/api",
		"file://localhost/srv/git/api.git",
		"file://host/srv/git/api.git",
	]) {
		await assertInvalid(address);
	}
});

test("edge: refuses a path that is no path of a repository", async () => {
	for (const address of [
		"git@github.com:/acme/api.git",
		"git@github.com:acme/api/",
		"git@github.com:acme//api",
		"git@github.com:acme/../api",
		"git@github.com:./api",
		"https://github.com/acme/%2e%2e/api",
		"https://github.com/acme/é",
		"file:///srv/git/../api.git",
		"file:///srv/git/é.git",
		"file:///srv//api.git",
		"file:///",
		"https://github.com",
		"git@gitlab.com:acme/../api",
	]) {
		await assertInvalid(address);
	}
});

test("edge: refuses a GitHub path that is not <org>/<name>", async () => {
	for (const address of [
		"git@github.com:api.git",
		"https://github.com/acme/api/more",
		"ssh://git@kanthorlabs.github.com/acme",
	]) {
		await assertInvalid(address);
	}
});

test("edge: refuses an ssh address without the user git", async () => {
	for (const address of [
		"bob@github.com:acme/api.git",
		"ssh://bob@github.com/acme/api.git",
		"ssh://github.com/acme/api.git",
		"@github.com:acme/api.git",
	]) {
		await assertInvalid(address);
	}
});

test("edge: refuses an address whose name has another character", async () => {
	for (const address of [
		"git@github.com:acme/a+b.git",
		"https://github.com/a~b/api",
		"file:///srv/git/a+b.git",
		"file:///srv/git/a%20b.git",
	]) {
		await assertInvalid(address);
	}
});

test("edge: names the host of another platform", async () => {
	for (const host of [
		"kanthorlabs.gitlab.com",
		"github.com.example.org",
		"notgithub.com",
		"gitlab.com",
	]) {
		await assertUnsupported(`git@${host}:acme/api.git`, host);
		await assertUnsupported(`ssh://git@${host}/acme/api.git`, host);
		await assertUnsupported(`https://${host}/group/sub/a+b.git`, host);
	}
});

test("edge: prints an error of the command line or the config first", async () => {
	const address = "git@gitlab.com:acme/api.git";
	await using home = await createInstance();
	readRefusal(await create(home.path, [address, "--name", "Acme/API"]), {
		code: "error.cli.option.invalid",
		detail: { option: "--name" },
		status: 2,
	});
	await using bare = await createHome();
	const result = await create(bare.path, [address]);
	assert.equal(result.status, 1, result.stderr);
	assert.equal(JSON.parse(result.stderr).code, "error.config.file.missing");
});
