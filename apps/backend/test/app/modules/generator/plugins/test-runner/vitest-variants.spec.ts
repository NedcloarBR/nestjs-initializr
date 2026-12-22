import "reflect-metadata";
import { TestRunnerPlugin } from "../../../../../../src/app/modules/generator/plugins/test-runner/test-runner.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("TestRunnerPlugin per NestJS version", () => {
	const generate = (nestVersion: "11" | "12") =>
		new TestRunnerPlugin().generate(makeContext({ testRunner: "vitest", nestVersion }));

	it.each(["11", "12"] as const)(
		"compiles tests with SWC on NestJS %s so DI gets decorator metadata",
		async (version) => {
			const result = await generate(version);

			expect(result.packages.map((p) => p.name)).toEqual(expect.arrayContaining(["unplugin-swc", "@swc/core", "vite"]));
			const config = result.files.find((f) => f.name === "vitest.config.ts")!.content;
			expect(config).toContain("swc.vite(");
			expect(config).toContain("tsconfigPaths: true");
			expect(config).toContain("ui: false");
		}
	);

	it.each([
		["11", "jest --runInBand"],
		["12", "node --experimental-vm-modules"]
	] as const)("runs Jest on NestJS %s with %s", async (nestVersion, command) => {
		const result = await new TestRunnerPlugin().generate(makeContext({ testRunner: "jest", nestVersion }));

		expect(result.scripts.find((script) => script.name === "test")?.command).toContain(command);
	});
});
