export type Case = {
	name: string;
	lesson: string;
	skill: boolean;
	held_out?: boolean;
	fileByName: Record<string, string>;
	prompt: string;
	expect: Record<string, string>;
};

export type CaseModule = { caseList: Case[] };
