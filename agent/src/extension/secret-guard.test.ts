import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	ErrorCode,
	SecretError,
	SecretKind,
} from "@kanthord/contracts/src/v1/secret.ts";
import { scanSecret } from "./secret-guard.ts";

const amazonText = `aws_key=AKIA${"IOSFODNN7EXAMPLE"}\n`;
const longText = "QUJDRA==\n".repeat(2_000_000);
const scanLimit = 10_000;
const failure = { name: SecretError.name, message: ErrorCode.scanFailed };

describe("secret scan", () => {
	test("happy case: a scan within its limit returns each match", async () => {
		assert.deepEqual(await scanSecret(amazonText, { limit: scanLimit }), [
			{ kind: SecretKind.awsAccessKeyId, line: 1 },
		]);
	});

	test("edge case: a scan fails closed at its limit and on an abort", async () => {
		await assert.rejects(scanSecret(longText, { limit: 1 }), failure);
		const controller = new AbortController();
		const aborted = assert.rejects(
			scanSecret(longText, { limit: scanLimit, signal: controller.signal }),
			failure,
		);
		controller.abort();
		await aborted;
		await assert.rejects(
			scanSecret(amazonText, { limit: scanLimit, signal: AbortSignal.abort() }),
			failure,
		);
	});
});
