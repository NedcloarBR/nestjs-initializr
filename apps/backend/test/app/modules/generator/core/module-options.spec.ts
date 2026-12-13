import "reflect-metadata";
import {
	getPluginMetadata,
	type ModuleOption,
	pluginRegistry
} from "../../../../../src/app/common/decorators/index.js";
import type { ModuleName } from "../../../../../src/app/constants/modules.js";
import type { NodeVersion } from "../../../../../src/app/constants/nest-versions.js";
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

	it("accepts the default of every option of every plugin", () => {
		const defaults = Object.fromEntries(
			pluginRegistry.getAll().flatMap((plugin) => {
				const metadata = getPluginMetadata(plugin);
				if (!metadata?.options) return [];
				const values = Object.entries(metadata.options).map(([name, option]) => [name, option.default]);
				return [[metadata.name, Object.fromEntries(values)]];
			})
		);

		expect(Object.keys(defaults)).toContain("typeorm");
		expect(validateModuleOptions(defaults as ModuleOptionsMetadata)).toEqual([]);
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

	it("reads the log files in the viewer, and the lines of the requests in their file", () => {
		const problems = (logger: Record<string, string[]>) => problemsFor({ logger: "native", moduleOptions: { logger } });

		expect(problems({ extensions: ["log-viewer"] })).toHaveLength(1);
		expect(problems({ extensions: ["log-viewer"], logFiles: ["errors"] })).toEqual([]);
		expect(problems({ logFields: [], logFiles: ["requests"] })).toHaveLength(1);
		expect(problems({ logFiles: ["jobs"] })).toEqual([
			'Option "logger.logFiles": "jobs" requires the schedule or bullmq module'
		]);
	});

	it("sends logs to OpenTelemetry only from the loggers it can read", () => {
		const problems = (logger?: MetadataDTO["logger"]) =>
			problemsFor({ logger, modules: ["opentelemetry"], moduleOptions: { opentelemetry: { signals: ["logs"] } } });

		expect(problems("pino")).toEqual([]);
		expect(problems("winston")).toEqual([]);
		expect(problems("native")).toHaveLength(1);
		expect(problems()).toHaveLength(1);
	});

	it("needs Docker for the database servers, the default included, but not for SQLite", () => {
		const modules: MetadataDTO["modules"] = ["prisma-standalone"];
		const moduleOptions = { "prisma-standalone": { database: "sqlite" } };

		expect(problemsFor({ modules })).toEqual(['Option "prisma-standalone.database": "postgres" requires Docker']);
		expect(problemsFor({ modules, docker: true })).toEqual([]);
		expect(problemsFor({ modules, moduleOptions })).toEqual([]);
	});

	it.each<ModuleName>(["typeorm", "sequelize", "prisma-standalone", "nestjs-prisma"])(
		"leaves SQL Server out of Node.js 20 in %s",
		(name) => {
			const onNode = (nodeVersion: NodeVersion) =>
				problemsFor({
					modules: [name],
					moduleOptions: { [name]: { database: "sqlserver" } },
					docker: true,
					packageJson: { name: "app", nodeVersion } as MetadataDTO["packageJson"]
				});

			expect(onNode("20")).toEqual([`Option "${name}.database": "sqlserver" requires Node.js 22 or 24`]);
			expect(onNode("22")).toEqual([]);
		}
	);

	it("runs Mercurius on Fastify only", () => {
		const moduleOptions = { graphql: { driver: "mercurius" } };
		expect(problemsFor({ modules: ["graphql"], moduleOptions })).toEqual([]);
		expect(problemsFor({ modules: ["graphql"], moduleOptions, mainType: "express" })).toEqual([
			'Option "graphql.driver": "mercurius" requires the fastify platform'
		]);
	});

	it("keeps the Baileys sessions only in a database module of the project", () => {
		const moduleOptions = { nestwhats: { platforms: ["baileys"], baileysAuth: "prisma" } };

		expect(problemsFor({ modules: ["nestwhats"], moduleOptions })).toEqual([
			'Option "nestwhats.baileysAuth": "prisma" requires the nestjs-prisma or prisma-standalone module'
		]);
		expect(
			problemsFor({
				modules: ["nestwhats", "prisma-standalone"],
				moduleOptions: {
					nestwhats: { platforms: ["baileys"], baileysAuth: "mongoose" },
					"prisma-standalone": { database: "sqlite" }
				}
			})
		).toEqual(['Option "nestwhats.baileysAuth": "mongoose" requires the mongoose module']);
		expect(
			problemsFor({
				modules: ["nestwhats", "prisma-standalone"],
				moduleOptions: { ...moduleOptions, "prisma-standalone": { database: "sqlite" } }
			})
		).toEqual([]);
	});

	it("keeps the locks in TypeORM only on PostgreSQL, the default included", () => {
		const locks = { lockStore: "typeorm" };
		const problem = 'Option "locks.lockStore": "typeorm" requires the typeorm module with database postgres';

		expect(problemsFor({ modules: ["locks"], moduleOptions: { locks } })).toEqual([problem]);
		expect(problemsFor({ modules: ["locks", "typeorm"], docker: true, moduleOptions: { locks } })).toEqual([]);
		expect(
			problemsFor({
				modules: ["locks", "typeorm"],
				docker: true,
				moduleOptions: { locks, typeorm: { database: "mysql" } }
			})
		).toEqual([problem]);
	});

	it("ignores the choices of modules that are not selected", () => {
		expect(problemsFor({ modules: ["config"], moduleOptions: { graphql: { driver: "mercurius" } } })).toEqual([]);
	});
});
