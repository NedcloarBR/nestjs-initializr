import "reflect-metadata";
import { TestRunnerPlugin } from "../../../../../../src/app/modules/generator/plugins/test-runner/test-runner.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("TestRunnerPlugin vitest variants", () => {
	const generate = (nestVersion: "11" | "12") =>
		new TestRunnerPlugin().generate(makeContext({ testRunner: "vitest", nestVersion }));

	it("compiles tests with SWC on NestJS 12 so Nest DI gets decorator metadata", async () => {
		const result = await generate("12");

		expect(result.packages.map((p) => p.name)).toEqual(expect.arrayContaining(["unplugin-swc", "vite"]));
		const config = result.files.find((f) => f.name === "vitest.config.ts")!.content;
		expect(config).toContain("swc.vite(");
		expect(config).toContain("ui: false");
	});

	it("keeps the NestJS 11 setup without SWC", async () => {
		const result = await generate("11");

		expect(result.packages.map((p) => p.name)).not.toContain("unplugin-swc");
		expect(result.files.find((f) => f.name === "vitest.config.ts")!.content).not.toContain("swc");
	});
});
