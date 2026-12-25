export type Case = {
	name: string;
	lesson: string;
	skill: boolean;
	held_out?: boolean;
	files: Record<string, string>;
	prompt: string;
	expect: Record<string, string>;
};
