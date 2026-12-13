import { type ChoiceContext, hasAvailableChoices, normalizeSavedModules, resolveModuleOptions } from "./module-options";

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

	it("only accepts one of the chosen languages as the default language", () => {
		const resolve = (i18n: Record<string, string | string[]>) =>
			resolveModuleOptions(["i18n"], { i18n }, context)?.i18n.fallbackLanguage;

		expect(resolve({ languages: ["en-US", "pt-BR"], fallbackLanguage: "pt-BR" })).toBe("pt-BR");
		expect(resolve({ languages: ["en-US", "fr-FR"], fallbackLanguage: "pt-BR" })).toBe("en-US");
		expect(resolve({ languages: ["fr-FR"], fallbackLanguage: "pt-BR" })).toBe("fr-FR");
	});

	it("keeps an optional list empty", () => {
		const saved = { necord: { extensions: [], intents: [] } };

		expect(resolveModuleOptions(["necord"], saved, context)).toEqual(saved);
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
