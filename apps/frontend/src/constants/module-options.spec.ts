import {
	type ChoiceContext,
	findMissingRequirements,
	getOptionChoices,
	hasAvailableChoices,
	isOptionShown,
	moduleOptions,
	normalizeSavedModules,
	resolveModuleOptions
} from "./module-options";

const context: ChoiceContext = { docker: true, mainType: "fastify", nodeVersion: "24" };
const withoutDocker: ChoiceContext = { ...context, docker: false };

describe("module options", () => {
	it("fills in the defaults of the selected modules only", () => {
		expect(resolveModuleOptions(["config", "prisma-standalone"], { swagger: { auth: [] } }, context)).toEqual({
			"prisma-standalone": { database: "postgres" }
		});
		expect(resolveModuleOptions(["config"], undefined, context)).toBeUndefined();
	});

	it("uses SQLite while Docker is off and returns to the saved database when it is back on", () => {
		const saved = { "prisma-standalone": { database: "mysql" } };

		expect(resolveModuleOptions(["prisma-standalone"], saved, withoutDocker)).toEqual({
			"prisma-standalone": { database: "sqlite" }
		});
		expect(resolveModuleOptions(["prisma-standalone"], saved, context)).toEqual(saved);
	});

	it("leaves SQL Server out of Node.js 20, saved or not", () => {
		const saved = { typeorm: { database: "sqlserver" } };
		const onNode = (nodeVersion: ChoiceContext["nodeVersion"]) =>
			resolveModuleOptions(["typeorm"], saved, { ...context, nodeVersion })?.typeorm.database;

		expect(onNode("20")).toBe("postgres");
		expect(onNode("22")).toBe("sqlserver");
	});

	it("only accepts one of the chosen languages as the default language", () => {
		const resolve = (i18n: Record<string, string | string[]>) =>
			resolveModuleOptions(["i18n"], { i18n }, context)?.i18n.fallbackLanguage;

		expect(resolve({ languages: ["en-US", "pt-BR"], fallbackLanguage: "pt-BR" })).toBe("pt-BR");
		expect(resolve({ languages: ["en-US", "fr-FR"], fallbackLanguage: "pt-BR" })).toBe("en-US");
		expect(resolve({ languages: ["fr-FR"], fallbackLanguage: "pt-BR" })).toBe("fr-FR");
	});

	it("keeps an optional list empty", () => {
		const saved = { necord: { extensions: [], intents: [], lavalinkPlugins: [] } };

		expect(resolveModuleOptions(["necord"], saved, context)).toEqual(saved);
	});

	it("drops saved choices that no longer exist", () => {
		const saved = { outbox: { outboxStore: "memory", extensions: ["example", "dead-letters"] } };

		expect(resolveModuleOptions(["outbox"], saved, context)?.outbox.extensions).toEqual(["dead-letters"]);
	});

	it("drops the extensions that need Docker while it is off", () => {
		const saved = { necord: { extensions: ["lavalink", "pagination"], intents: ["Guilds"] } };

		expect(resolveModuleOptions(["necord"], saved, withoutDocker)?.necord.extensions).toEqual(["pagination"]);
		expect(hasAvailableChoices("necord", withoutDocker)).toBe(true);
	});

	it("turns the modules of old configs into extensions", () => {
		expect(normalizeSavedModules(["swagger", "scalar-api-reference", "necord", "necord-lavalink"])).toEqual({
			modules: ["swagger", "necord"],
			moduleOptions: {
				swagger: { extensions: ["scalar-api-reference"] },
				necord: { extensions: ["lavalink"] }
			}
		});
	});
});

describe("baileys session option", () => {
	const option = moduleOptions.nestwhats?.find(({ name }) => name === "baileysAuth");
	const baileys = { nestwhats: { platforms: ["baileys"] } };

	it("only offers the databases of the selected modules", () => {
		if (!option) throw new Error("missing baileysAuth option");
		const saved = { nestwhats: { platforms: ["baileys"], baileysAuth: "typeorm" } };

		expect(getOptionChoices("nestwhats", option, saved, { ...context, modules: ["nestwhats"] })).toEqual(["files"]);
		expect(
			getOptionChoices("nestwhats", option, saved, {
				...context,
				modules: ["nestwhats", "prisma-standalone", "typeorm"]
			})
		).toEqual(["typeorm"]);
	});

	it("is only shown while Baileys is chosen", () => {
		if (!option) throw new Error("missing baileysAuth option");

		expect(isOptionShown("nestwhats", option, baileys, context)).toBe(true);
		expect(isOptionShown("nestwhats", option, undefined, context)).toBe(false);
	});

	it("offers the TypeORM lock store only with TypeORM on PostgreSQL, its default included", () => {
		const choice = moduleOptions.locks?.[0]?.choices.find(({ value }) => value === "typeorm");
		if (!choice) throw new Error("locks.lockStore has no typeorm choice");

		expect(findMissingRequirements(choice, context)).toEqual(["option"]);
		expect(findMissingRequirements(choice, { ...context, modules: ["locks", "typeorm"] })).toEqual([]);
		expect(
			findMissingRequirements(choice, {
				...context,
				modules: ["locks", "typeorm"],
				moduleOptions: { typeorm: { database: "mysql" } }
			})
		).toEqual(["option"]);
	});
});
