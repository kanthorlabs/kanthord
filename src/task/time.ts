import { z } from "zod";

const readTime = (text: string) => {
	try {
		return Temporal.Instant.from(text).epochMilliseconds;
	} catch {
		return undefined;
	}
};

export const timeSchema = z.string().transform(readTime).pipe(z.number());
