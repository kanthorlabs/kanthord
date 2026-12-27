import { z } from "zod";
import type { Refusal } from "../error.ts";

const addressSchema = z.string();

export const refuseUnreachable = (address: string): Refusal => {
	const checkedAddress = z.parse(addressSchema, address);
	return {
		failure: {
			code: "error.repository.address.unreachable",
			message: "git cannot read the repository at this address.",
			detail: { address: checkedAddress },
		},
	};
};
