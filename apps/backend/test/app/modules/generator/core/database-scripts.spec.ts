import "reflect-metadata";
import { databaseScripts, runScriptCommand } from "../../../../../src/app/modules/generator/core/database-scripts.js";
import { generateProject } from "../../../../helpers/generate-project.js";

const run = runScriptCommand("yarn");
const names = (scripts: { name: string }[]) => scripts.map(({ name }) => name);

describe("database scripts", () => {
	it("keeps the plain names with a single ORM", () => {
		const scripts = databaseScripts(
			[
				{ orm: "drizzle", action: "seed", command: "seed" },
				{ orm: "drizzle", action: "migrate", command: "drizzle-kit migrate" }
			],
			run
		);

		expect(names(scripts)).toEqual(["db:migrate", "db:seed"]);
	});

	it("runs migrations and seeds of every ORM with one command, and keeps each one apart", () => {
		const scripts = databaseScripts(
			[
				{ orm: "typeorm", action: "migrate", command: "typeorm" },
				{ orm: "prisma", action: "migrate", command: "prisma migrate deploy" },
				{ orm: "prisma", action: "studio", command: "prisma studio" }
			],
			run
		);

		expect(scripts[0]).toEqual(
			expect.objectContaining({ name: "db:migrate", command: "yarn db:prisma:migrate && yarn db:typeorm:migrate" })
		);
		expect(names(scripts)).toEqual(["db:migrate", "db:prisma:migrate", "db:typeorm:migrate", "db:prisma:studio"]);
	});

	it("no longer lets Drizzle hide the migrations of Prisma", async () => {
		const { scripts, file } = await generateProject({
			modules: ["drizzle", "prisma-standalone", "typeorm"],
			packageManager: "pnpm",
			moduleOptions: {
				typeorm: { database: "sqlite", extensions: ["migrations", "seeds"] },
				drizzle: { database: "sqlite" }
			}
		});

		expect(scripts).toEqual(
			expect.arrayContaining(["db:migrate", "db:seed", "db:prisma:migrate", "db:drizzle:migrate", "db:typeorm:migrate"])
		);
		expect(scripts).not.toContain("migration:run");
		expect(file("README.md")).toContain("$ pnpm db:migrate");
		expect(file("README.md")).toContain("## Database");
		expect(file("README.md")).not.toContain("npm run");
	});
});
