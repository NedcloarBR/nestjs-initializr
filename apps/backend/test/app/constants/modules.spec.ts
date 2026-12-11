import "reflect-metadata";
import { pluginRegistry } from "../../../src/app/common/decorators/index.js";
import { MODULE_NAMES } from "../../../src/app/constants/modules.js";
import { loadPlugins } from "../../../src/app/modules/generator/core/index.js";

describe("MODULE_NAMES", () => {
	it("lists only modules that have a generator plugin", async () => {
		await loadPlugins();

		expect(MODULE_NAMES.filter((name) => !pluginRegistry.has(name))).toEqual([]);
	});
});
