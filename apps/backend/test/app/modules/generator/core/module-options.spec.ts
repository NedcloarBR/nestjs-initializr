import "reflect-metadata";
import { validateModuleOptions } from "../../../../../src/app/modules/generator/core/module-options.js";
import { loadPlugins } from "../../../../../src/app/modules/generator/core/plugin-loader.js";
import type { ModuleOptionsMetadata } from "../../../../../src/app/modules/generator/dtos/metadata.dto.js";

describe("validateModuleOptions()", () => {
	beforeAll(() => loadPlugins());

	it.each<[string, ModuleOptionsMetadata | undefined]>([
		["no options", undefined],
		["a list option", { nestwhats: { platforms: ["baileys", "whatsapp-web.js"] } }],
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
