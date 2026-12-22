import { readFileSync } from "node:fs";
import path from "node:path";
import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { APP_ROOT } from "../../../../../constants/paths.js";
import { when } from "../../../core/template-utils.js";
import type { TableSet } from "../../database/project-tables.js";
import { DRIZZLE_MIGRATIONS_DIR, type DrizzleDatabase, drizzleDrivers } from "./drizzle.templates.js";

const INITIAL_MIGRATION = "0000_initial";
const INITIAL_MIGRATION_DATE = 1790000000008;

/** Version of the snapshot format of each dialect */
const entryVersions: Record<DrizzleDatabase, string> = { postgres: "7", mysql: "5", sqlite: "6" };

/** Output of `drizzle-kit generate` for the schemas of each set of tables: generate it again when they change */
const asset = (database: DrizzleDatabase, tables: TableSet, file: string): string =>
	readFileSync(path.join(APP_ROOT, "assets", "migrations", "drizzle", database, tables, file), "utf8").trim();

/** Drizzle Kit compares the next schema with the snapshot, so it holds every table of the project */
function snapshot(database: DrizzleDatabase, tables: readonly TableSet[]): string {
	const snapshots = tables.map((set) => JSON.parse(asset(database, set, "snapshot.json")) as { tables: object });
	const merged = { ...snapshots[0], tables: Object.assign({}, ...snapshots.map((each) => each.tables)) };
	return JSON.stringify(merged, null, 2);
}

export function drizzleMigrationFiles(database: DrizzleDatabase, tables: readonly TableSet[]): GeneratedFile[] {
	const hasTables = tables.length > 0;
	const entry = {
		idx: 0,
		version: entryVersions[database],
		when: INITIAL_MIGRATION_DATE,
		tag: INITIAL_MIGRATION,
		breakpoints: true
	};
	const journal = { version: "7", dialect: drizzleDrivers[database].dialect, entries: when(hasTables, entry) };
	const metaDir = `${DRIZZLE_MIGRATIONS_DIR}/meta`;
	const files = [{ name: "_journal.json", path: metaDir, content: JSON.stringify(journal, null, 2) }];
	if (!hasTables) return files;
	return [
		...files,
		{
			name: `${INITIAL_MIGRATION}.sql`,
			path: DRIZZLE_MIGRATIONS_DIR,
			content: tables.map((set) => asset(database, set, "migration.sql")).join("\n--> statement-breakpoint\n")
		},
		{ name: "0000_snapshot.json", path: metaDir, content: snapshot(database, tables) }
	];
}
