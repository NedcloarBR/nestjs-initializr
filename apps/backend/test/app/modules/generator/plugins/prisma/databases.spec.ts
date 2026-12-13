import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const generate = (database: string, docker: boolean, withConfig = false) =>
	generateProject({
		modules: withConfig ? ["config", "prisma-standalone"] : ["prisma-standalone"],
		moduleOptions: { "prisma-standalone": { database } },
		docker
	});

describe("Prisma databases", () => {
	it.each([
		["postgres", "postgresql", "PrismaPg", "@prisma/adapter-pg"],
		["mysql", "mysql", "PrismaMariaDb", "@prisma/adapter-mariadb"],
		["mariadb", "mysql", "PrismaMariaDb", "@prisma/adapter-mariadb"],
		["sqlserver", "sqlserver", "PrismaMssql", "@prisma/adapter-mssql"],
		["sqlite", "sqlite", "PrismaBetterSqlite3", "@prisma/adapter-better-sqlite3"]
	])("connects %s through its driver adapter", async (database, provider, adapter, pkg) => {
		const { errors, file, packages } = await generate(database, true);

		expect(errors).toEqual([]);
		expect(file("prisma/schema.prisma")).toContain(`provider = "${provider}"`);
		expect(file("src/database/prisma/prisma.service.ts")).toContain(`new ${adapter}(`);
		expect(packages).toContain(pkg);
	});

	it.each(["mysql", "mariadb", "sqlserver"])(
		"starts %s hardened and reachable from the host only",
		async (database) => {
			const { file } = await generate(database, true);
			const compose = file("docker-compose.yml");

			expect(compose).not.toContain("\t");
			expect(compose).toContain("condition: service_healthy");
			expect(compose).toContain("no-new-privileges:true");
			expect(compose.split(new RegExp(`^ {2}${database}:$`, "m"))[1]).toContain("read_only: true");
			for (const port of compose.match(/- "[^"]*:\d+"/g) ?? []) expect(port).toMatch(/127\.0\.0\.1|4404|PORT/);
		}
	);

	it("keeps SQLite in a file, without Docker", async () => {
		const { errors, file, paths } = await generate("sqlite", false);

		expect(errors).toEqual([]);
		expect(file(".env")).toMatch(/DATABASE_URL="?file:/);
		expect(paths).not.toContain("docker-compose.yml");
	});

	it("applies the migrations of SQLite when the container starts, since the file is in its volume", async () => {
		const { file } = await generate("sqlite", true);
		expect(file("docker/app/Dockerfile")).toContain("prisma migrate deploy && exec node dist/main");
		expect(file("docker-compose.yml")).toContain("app-data:/usr/src/app/data");
	});

	it("injects the database config when the config module is selected", async () => {
		const { file } = await generate("sqlite", false, true);
		const service = file("src/database/prisma/prisma.service.ts");

		expect(service).toContain("@Inject(prismaDatabaseConfig.KEY) config: PrismaDatabaseConfig");
		expect(service).toContain("config.url");
		expect(service).not.toContain("process.env");
	});
});
