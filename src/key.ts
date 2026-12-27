import { z } from "zod";

// allow-regex: a key is lowercase letters and digits with single hyphens between them
const keyForm = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const keySchema = z.string().regex(keyForm);
