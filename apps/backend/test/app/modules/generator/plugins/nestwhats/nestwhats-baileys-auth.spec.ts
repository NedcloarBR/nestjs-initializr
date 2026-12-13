import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const STORE = "src/modules/nestwhats/baileys-auth.store.ts";
const MODULE = "src/modules/nestwhats/nestwhats.module.ts";

describe("NestWhats sessions of Baileys", () => {
	const generate = (platforms: string[], prisma: "prisma-standalone" | "nestjs-prisma", database = "postgres") =>
		generateProject({
			modules: ["nestwhats", prisma],
			nestVersion: prisma === "nestjs-prisma" ? "11" : "12",
			docker: true,
			moduleOptions: { nestwhats: { platforms, baileysAuth: "prisma" }, [prisma]: { database } }
		});

	it("keeps them in files by default", async () => {
		const { file, paths } = await generateProject({
			modules: ["nestwhats", "prisma-standalone"],
			docker: true,
			moduleOptions: { nestwhats: { platforms: ["baileys"] } }
		});

		expect(file(MODULE)).toContain('authDir: ".baileys_auth"');
		expect(file("prisma/schema.prisma")).not.toContain("BaileysAuth");
		expect(paths).not.toContain(STORE);
		expect(file("docker-compose.yml")).toContain(".baileys_auth");
	});

	it("keeps them in the database of prisma-standalone", async () => {
		const { file, errors } = await generate(["baileys"], "prisma-standalone");
		const module = file(MODULE);

		expect(errors).toEqual([]);
		expect(module).toContain("NestWhatsModuleCore.forRootAsync({");
		expect(module).toContain("inject: [PrismaService]");
		expect(module).toContain("authStore: baileysAuthStore(prisma)");
		expect(file(STORE)).toContain("export function baileysAuthStore(prisma: PrismaService)");
		expect(file("prisma/schema.prisma")).toContain("value     String @db.Text");
		expect(file("docker-compose.yml")).not.toContain(".baileys_auth");
	});

	it("keeps them in the global client of nestjs-prisma, with large values on MySQL", async () => {
		const { file } = await generate(["baileys"], "nestjs-prisma", "mysql");

		expect(file(MODULE)).toContain("inject: [PRISMA_SERVICE]");
		expect(file(STORE)).toContain("export function baileysAuthStore(prisma: PrismaClientType)");
		expect(file("src/database/prisma/prisma.module.ts")).toContain("isGlobal: true");
		expect(file("prisma/schema.prisma")).toContain("@db.LongText");
	});

	it("keeps them in a TypeORM entity of the chosen database", async () => {
		const { file, errors } = await generateProject({
			modules: ["nestwhats", "prisma-standalone", "typeorm"],
			moduleOptions: {
				nestwhats: { platforms: ["baileys"], baileysAuth: "typeorm" },
				"prisma-standalone": { database: "postgres" },
				typeorm: { database: "mariadb" }
			}
		});

		expect(errors).toEqual([]);
		expect(file(MODULE)).toContain("imports: [TypeOrmModule.forFeature([BaileysAuth])]");
		expect(file(MODULE)).toContain("authStore: baileysAuthStore(auth)");
		expect(file("src/modules/nestwhats/baileys-auth.entity.ts")).toContain('@Column({ type: "longtext" })');
		expect(file("src/database/typeorm/migrations/1765584000000-BaileysAuth.ts")).toContain(
			'{ name: "value", type: "longtext" }'
		);
		expect(file("src/database/typeorm/typeorm.module.ts")).toContain("migrationsRun: true");
		expect(file("prisma/schema.prisma")).not.toContain("BaileysAuth");
	});

	it.each([
		["sequelize", "inject: [getConnectionToken()]", "sequelize.define<Model<AuthRecord>>("],
		["mongoose", "connection: Connection", 'collection: "baileys_auth"']
	])("keeps them with %s", async (store, injection, table) => {
		const { file, errors } = await generateProject({
			modules: ["nestwhats", store],
			moduleOptions: { nestwhats: { platforms: ["baileys"], baileysAuth: store } }
		});

		expect(errors).toEqual([]);
		expect(file(MODULE)).toContain(injection);
		expect(file(STORE)).toContain(table);
	});

	it("names the clients when whatsapp-web.js runs too, which keeps its folder", async () => {
		const { file } = await generate(["whatsapp-web.js", "baileys"], "prisma-standalone");

		expect(file(MODULE)).toContain('clientNames: ["wwebjs", "baileys"]');
		expect(file("docker-compose.yml")).toContain(".wwebjs_auth");
	});

	it("ignores the option without Baileys", async () => {
		const { file, paths } = await generate(["whatsapp-web.js"], "prisma-standalone");

		expect(file(MODULE)).toContain("NestWhatsModuleCore.forRoot({");
		expect(paths).not.toContain(STORE);
	});
});
