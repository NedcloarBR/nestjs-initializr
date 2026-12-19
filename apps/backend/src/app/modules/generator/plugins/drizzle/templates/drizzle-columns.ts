import type { DrizzleDatabase } from "./drizzle.templates.js";

interface Dialect {
	entry: string;
	/** Function that declares a table */
	table: string;
	/** Functions of the columns, for the import */
	integerName: string;
	otherNames: string[];
	/** Columns, where `$` stands for the name */
	text: (length: string) => string;
	integer: string;
	date: string;
}

export const drizzleDialects: Record<DrizzleDatabase, Dialect> = {
	postgres: {
		entry: "drizzle-orm/pg-core",
		table: "pgTable",
		integerName: "integer",
		otherNames: ["timestamp", "varchar"],
		text: (length) => `varchar("$", { length: ${length} })`,
		integer: 'integer("$")',
		date: 'timestamp("$", { withTimezone: true })'
	},
	mysql: {
		entry: "drizzle-orm/mysql-core",
		table: "mysqlTable",
		integerName: "int",
		otherNames: ["timestamp", "varchar"],
		text: (length) => `varchar("$", { length: ${length} })`,
		integer: 'int("$")',
		date: 'timestamp("$", { fsp: 3 })'
	},
	sqlite: {
		entry: "drizzle-orm/sqlite-core",
		table: "sqliteTable",
		integerName: "integer",
		otherNames: ["text"],
		text: (length) => `text("$", { length: ${length} })`,
		integer: 'integer("$")',
		date: 'integer("$", { mode: "timestamp_ms" })'
	}
};

/** Names a schema file imports; SQLite keeps its dates in integers, so it always needs them */
export function drizzleTableImports(database: DrizzleDatabase, { integers } = { integers: true }): string {
	const { table, integerName, otherNames } = drizzleDialects[database];
	const withIntegers = integers || database === "sqlite";
	return [...(withIntegers ? [integerName] : []), table, ...otherNames].join(", ");
}

export const drizzleColumn = (name: string, type: string): string => type.replace("$", name);
