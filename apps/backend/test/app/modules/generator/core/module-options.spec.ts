import "reflect-metadata";
import {
	getPluginMetadata,
	type ModuleOption,
	pluginRegistry
} from "../../../../../src/app/common/decorators/index.js";
import {
	enableOptionPlugins,
	validateChoiceRequirements,
	validateModuleOptions
} from "../../../../../src/app/modules/generator/core/module-options.js";
import { loadPlugins } from "../../../../../src/app/modules/generator/core/plugin-loader.js";
import type { MetadataDTO, ModuleOptionsMetadata } from "../../../../../src/app/modules/generator/dtos/metadata.dto.js";

describe("validateModuleOptions()", () => {
	beforeAll(() => loadPlugins());

	it.each<[string, ModuleOptionsMetadata | undefined]>([
		["no options", undefined],
		["a list option", { nestwhats: { platforms: ["baileys", "whatsapp-web.js"] } }],
		["an empty optional list", { nestwhats: { extensions: [] } }],
		["a single-value option", { "prisma-standalone": { database: "postgres" } }]
	])("accepts %s", (_name, options) => {
		expect(validateModuleOptions(options)).toEqual([]);
	});

	it.each<[string, unknown, string]>([
		["a module without options", { config: { a: "b" } }, 'Module "config" has no options'],
		["an unknown module", { nope: {} }, 'Module "nope" has no options'],
		["an unknown option", { nestwhats: { color: "red" } }, 'Module "nestwhats" has no option "color"'],
		["options that are not an object", { nestwhats: null }, 'Options of "nestwhats" must be an object'],
		["an empty list", { nestwhats: { platforms: [] } }, "must be a non-empty list of"],
		["a repeated value", { nestwhats: { platforms: ["baileys", "baileys"] } }, "must be a non-empty list of"],
		["a string where a list is expected", { nestwhats: { platforms: "baileys" } }, "must be a non-empty list of"],
		["an unknown value", { "prisma-standalone": { database: "oracle" } }, "must be one of: postgres"]
	])("rejects %s", (_name, options, message) => {
		expect(validateModuleOptions(options as ModuleOptionsMetadata)).toEqual([expect.stringContaining(message)]);
	});
});

describe("enableOptionPlugins()", () => {
	beforeAll(() => loadPlugins());

	const modulesFor = (modules: string[], moduleOptions?: ModuleOptionsMetadata) =>
		enableOptionPlugins({ modules, moduleOptions } as MetadataDTO).modules;

	it("turns the Necord extensions into their plugins", () => {
		const options = { necord: { extensions: ["pagination", "lavalink"] } };
		expect(modulesFor(["necord"], options)).toEqual(["necord", "necord-pagination", "necord-lavalink"]);
	});

	it("turns the Swagger extension into the Scalar plugin", () => {
		const options = { swagger: { extensions: ["scalar-api-reference"] } };
		expect(modulesFor(["swagger"], options)).toEqual(["swagger", "scalar-api-reference"]);
	});

	it("ignores options of modules that are not selected", () => {
		expect(modulesFor(["config"], { necord: { extensions: ["lavalink"] } })).toEqual(["config"]);
	});

	it("still accepts the extensions listed as modules, without repeating them", () => {
		const modules = ["necord", "necord-lavalink"];
		expect(modulesFor(modules)).toEqual(modules);
		expect(modulesFor(modules, { necord: { extensions: ["lavalink"] } })).toEqual(modules);
	});

	it("leaves options that do not enable plugins alone", () => {
		expect(modulesFor(["nestwhats"], { nestwhats: { extensions: ["dashboard"] } })).toEqual(["nestwhats"]);
	});

	it("only enables plugins that exist", () => {
		const enabled = pluginRegistry.getAll().flatMap((PluginClass) => {
			const metadata = getPluginMetadata(PluginClass);
			const prefixOf = ({ enablesPlugins }: ModuleOption) =>
				typeof enablesPlugins === "object" ? enablesPlugins.prefix : `${metadata?.name}-`;
			return Object.values(metadata?.options ?? {}).flatMap((option) =>
				option.multiple && option.enablesPlugins ? option.values.map((value) => `${prefixOf(option)}${value}`) : []
			);
		});
		expect(enabled).toContain("necord-lavalink");
		expect(enabled.filter((name) => !pluginRegistry.get(name))).toEqual([]);
	});
});

describe("validateChoiceRequirements()", () => {
	beforeAll(() => loadPlugins());

	const problemsFor = (metadata: Partial<MetadataDTO>) =>
		validateChoiceRequirements({
			mainType: "fastify",
			docker: false,
			packageJson: { name: "app", nodeVersion: "24" },
			...metadata
		} as MetadataDTO);

	it("needs Docker for the database servers, the default included, but not for SQLite", () => {
		const modules: MetadataDTO["modules"] = ["prisma-standalone"];
		const moduleOptions = { "prisma-standalone": { database: "sqlite" } };

		expect(problemsFor({ modules })).toEqual(['Option "prisma-standalone.database": "postgres" requires Docker']);
		expect(problemsFor({ modules, docker: true })).toEqual([]);
		expect(problemsFor({ modules, moduleOptions })).toEqual([]);
	});

	it("rejects SQLite on the Node.js release its driver dropped", () => {
		const packageJson = { name: "app", nodeVersion: "21" } as MetadataDTO["packageJson"];
		const moduleOptions = { "prisma-standalone": { database: "sqlite" } };
		expect(problemsFor({ modules: ["prisma-standalone"], moduleOptions, packageJson })).toEqual([
			expect.stringContaining("requires Node.js 20, 22, 23, 24")
		]);
	});

	it("runs Mercurius on Fastify only", () => {
		const moduleOptions = { graphql: { driver: "mercurius" } };
		expect(problemsFor({ modules: ["graphql"], moduleOptions })).toEqual([]);
		expect(problemsFor({ modules: ["graphql"], moduleOptions, mainType: "express" })).toEqual([
			'Option "graphql.driver": "mercurius" requires the fastify platform'
		]);
	});

	it("ignores the choices of modules that are not selected", () => {
		expect(problemsFor({ modules: ["config"], moduleOptions: { graphql: { driver: "mercurius" } } })).toEqual([]);
	});
});
