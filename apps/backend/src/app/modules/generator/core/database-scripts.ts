export const DATABASE_SCRIPTS_STATE = "scripts:database";

/** What a script does to the database, in the order the README lists them */
export const DATABASE_ACTIONS = [
	"migrate",
	"migration:generate",
	"migration:revert",
	"push",
	"seed",
	"studio"
] as const;
export type DatabaseAction = (typeof DATABASE_ACTIONS)[number];

export type Orm = "typeorm" | "drizzle" | "prisma";

/** A command of an ORM, written by the core plugin as `db:<action>` (see BasePlugin.addDatabaseScript) */
export interface DatabaseScript {
	orm: Orm;
	action: DatabaseAction;
	command: string;
}

export interface NamedDatabaseScript {
	name: string;
	command: string;
	/** What it does, for the README */
	description: string;
}

/** Actions that make sense for every database at once: one command runs them all */
const COMBINED_ACTIONS: readonly DatabaseAction[] = ["migrate", "seed"];

const DESCRIPTIONS: Record<DatabaseAction, string> = {
	migrate: "apply the migrations that have not run yet",
	"migration:generate": "write a migration with the changes made to the schema",
	"migration:revert": "undo the last migration",
	push: "make the database match the schema without a migration (development only)",
	seed: "fill the tables with the data of the seeds",
	studio: "open a page to browse and edit the data"
};

export type RunScript = (name: string) => string;

export function runScriptCommand(packageManager: "npm" | "yarn" | "pnpm"): RunScript {
	return (name) => (packageManager === "npm" ? `npm run ${name}` : `${packageManager} ${name}`);
}

const byAction = (a: DatabaseScript, b: DatabaseScript) =>
	DATABASE_ACTIONS.indexOf(a.action) - DATABASE_ACTIONS.indexOf(b.action) || a.orm.localeCompare(b.orm);

/**
 * With one ORM, `db:<action>`. With several, each one gets `db:<orm>:<action>`, and `db:migrate` and `db:seed`
 * run those of every ORM, so the same commands work whatever the project has
 */
export function databaseScripts(scripts: readonly DatabaseScript[], run: RunScript): NamedDatabaseScript[] {
	const sorted = [...scripts].sort(byAction);
	if (new Set(sorted.map(({ orm }) => orm)).size <= 1) {
		return sorted.map(({ action, command }) => ({ name: `db:${action}`, command, description: DESCRIPTIONS[action] }));
	}

	const own = sorted.map(({ orm, action, command }) => ({
		action,
		name: `db:${orm}:${action}`,
		command,
		description: `${DESCRIPTIONS[action]}, ${orm} only`
	}));
	const combined = COMBINED_ACTIONS.flatMap((action) => {
		const names = own.filter((script) => script.action === action).map(({ name }) => name);
		if (names.length === 0) return [];
		return [
			{
				name: `db:${action}`,
				command: names.map(run).join(" && "),
				description: `${DESCRIPTIONS[action]}, every database`
			}
		];
	});
	return [...combined, ...own.map(({ name, command, description }) => ({ name, command, description }))];
}

/** The "Database" section of the README; empty without scripts */
export function databaseSection(scripts: readonly NamedDatabaseScript[], run: RunScript): string {
	if (scripts.length === 0) return "";
	const lines = scripts.map(({ name, description }) => `# ${description}\n$ ${run(name)}`);
	return `## Database\n\n\`\`\`bash\n${lines.join("\n\n")}\n\`\`\`\n\n`;
}
