import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const MIGRATIONS = "src/database/drizzle/migrations";

describe("DrizzlePlugin", () => {
	it.each([
		["postgres", "drizzle-orm/node-postgres", "pgTable"],
		["mysql", "drizzle-orm/mysql2", "mysqlTable"],
		["sqlite", "drizzle-orm/better-sqlite3", "sqliteTable"]
	])("connects to %s with its own driver and an initial migration", async (database, entry, table) => {
		const { file, errors } = await generateProject({
			modules: ["config", "drizzle", "authentication"],
			nestVersion: "12",
			docker: true,
			moduleOptions: { drizzle: { database } }
		});
		const snapshot = JSON.parse(file(`${MIGRATIONS}/meta/0000_snapshot.json`));

		expect(errors).toEqual([]);
		expect(file("src/database/drizzle/drizzle.module.ts")).toContain(`from "${entry}/migrator"`);
		expect(file("src/modules/auth/users.schema.ts")).toContain(table);
		expect(file(`${MIGRATIONS}/0000_initial.sql`)).toContain("CREATE TABLE");
		expect(file("drizzle.config.ts")).toContain(`dialect: "${snapshot.dialect}"`);
		expect(file("nest-cli.json")).toContain("database/drizzle/migrations/**/*");
	});

	it("leaves the migrations to Drizzle Kit without the extensions, with an empty journal to start from", async () => {
		const { file, errors } = await generateProject({
			modules: ["drizzle"],
			moduleOptions: { drizzle: { database: "sqlite", extensions: [] } }
		});

		expect(errors).toEqual([]);
		expect(file("src/database/drizzle/drizzle.module.ts")).not.toContain("migrate");
		expect(JSON.parse(file(`${MIGRATIONS}/meta/_journal.json`)).entries).toEqual([]);
	});

	it("shares a project with TypeORM, each with its own database, and the accounts in only one", async () => {
		const { file, errors } = await generateProject({
			modules: ["typeorm", "drizzle", "health", "authentication"],
			nestVersion: "12",
			docker: true
		});

		expect(errors).toEqual([]);
		expect(file("docker/postgres/databases.sql")).toMatch(/CREATE DATABASE drizzle;\nCREATE DATABASE typeorm;/);
		expect(file("src/modules/auth/users.repository.ts")).toContain('from "typeorm"');
		expect(JSON.parse(file(`${MIGRATIONS}/meta/_journal.json`)).entries).toEqual([]);
		expect(file("src/modules/health/health.controller.ts")).toContain("this.drizzle.execute(sql`select 1`)");
	});
});
