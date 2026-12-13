import { Writable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { functionOf, withMethod } from "@kanthord/contracts/src/method.ts";
import { z } from "zod";

const SettleWatchParams = z.object({
	file: withMethod<Writable>(["write"]),
	settle: functionOf<() => void>(),
});
export type SettleWatchParams = z.infer<typeof SettleWatchParams>;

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
	settle: () => void;
}

const scan = (state: SettleScan, text: string): void => {
	const lineList = `${state.rest}${text}`.split(lineFeed);
	state.rest = lineList.pop() ?? "";
	if (lineList.some(isSettledLine)) {
		state.settle();
	}
};

export const settleWatchOf = (params: SettleWatchParams): Writable => {
	z.parse(SettleWatchParams, params);
	const state: SettleScan = {
		decoder: new StringDecoder("utf8"),
		rest: "",
		settle: params.settle,
	};
	return new Writable({
		write: (chunk: Buffer, _encoding, callback) => {
			scan(state, state.decoder.write(chunk));
			params.file.write(chunk, callback);
		},
	});
};
