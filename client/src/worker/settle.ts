import { Writable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import { z } from "zod";

const SettleWatchParams = z.object({
	file: withMethod<Writable>(["write"]),
});
export type SettleWatchParams = z.infer<typeof SettleWatchParams>;

export interface SettleWatch {
	file: Writable;
	settled: Promise<void>;
}

const settledType = "agent_settled";
const lineFeed = "\n";

const typeOf = (line: string): unknown => {
	try {
		const value: unknown = JSON.parse(line);
		return typeof value === "object" && value !== null && "type" in value
			? value.type
			: undefined;
	} catch {
		return undefined;
	}
};

const isSettledLine = (line: string): boolean =>
	line.includes(settledType) && typeOf(line) === settledType;

interface SettleScan {
	decoder: StringDecoder;
	rest: string;
	settled: PromiseWithResolvers<void>;
}

const scan = (state: SettleScan, text: string): void => {
	const lineList = `${state.rest}${text}`.split(lineFeed);
	state.rest = lineList.pop() ?? "";
	if (lineList.some(isSettledLine)) {
		state.settled.resolve();
	}
};

export const settleWatchOf = (params: SettleWatchParams): SettleWatch => {
	z.parse(SettleWatchParams, params);
	const state: SettleScan = {
		decoder: new StringDecoder("utf8"),
		rest: "",
		settled: Promise.withResolvers<void>(),
	};
	const file = new Writable({
		write: (chunk: Buffer, _encoding, callback) => {
			scan(state, state.decoder.write(chunk));
			params.file.write(chunk, callback);
		},
	});
	return { file, settled: state.settled.promise };
};
