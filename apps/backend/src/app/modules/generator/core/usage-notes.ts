export const USAGE_NOTES_STATE = "readme:usage";

/** How to use a module that comes configured and nothing else (see BasePlugin.addUsage) */
export interface UsageNote {
	title: string;
	/** One or two sentences, in Markdown */
	text: string;
	/** TypeScript a developer copies into a module of their own */
	code?: string;
}

/** Where the snippets are meant to go: in an ES modules project their imports are relative to it */
export const USAGE_SNIPPETS_DIR = "src/modules/example";

const indentWithTabs = (code: string): string =>
	code.replace(/^(?: {2})+/gm, (indent) => "\t".repeat(indent.length / 2));

const section = ({ title, text, code }: UsageNote, tabs: boolean): string => {
	const lines = code?.trim();
	const snippet = lines && `\`\`\`ts\n${tabs ? indentWithTabs(lines) : lines}\n\`\`\``;
	return [`### ${title}`, text, ...(snippet ? [snippet] : [])].join("\n\n");
};

/** The "Modules" section of the README, in alphabetical order; empty without notes */
export function usageSection(notes: readonly UsageNote[], { tabs }: { tabs: boolean }): string {
	if (notes.length === 0) return "";
	const intro = `What this project has installed and configured, and how to use it. The snippets are files of a module of yours, such as \`${USAGE_SNIPPETS_DIR}/example.service.ts\`.`;
	const sorted = [...notes].sort((a, b) => a.title.localeCompare(b.title));
	return `${["## Modules", intro, ...sorted.map((note) => section(note, tabs))].join("\n\n")}\n\n`;
}
