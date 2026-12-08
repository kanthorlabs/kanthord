import { KanthordError } from "../error.ts";

export class RecordFormatError extends KanthordError {}

export class RecordValueError extends KanthordError {}

export class RecordLinkError extends KanthordError {}

export class DirectoryLayoutError extends KanthordError {}

export class ConventionError extends KanthordError {}

export class StatusMoveError extends KanthordError {}
