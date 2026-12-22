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

	// NestJS 12 itself and, on 11, the path-to-regexp of @fastify/middie are ESM-only
	it.each(["11", "12"] as const)("runs Jest on NestJS %s with the VM modules of Node.js", async (nestVersion) => {
		const result = await new TestRunnerPlugin().generate(makeContext({ testRunner: "jest", nestVersion }));

		expect(result.scripts.find((script) => script.name === "test")?.command).toContain(
			"node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand"
		);
	});

	it.each([
		["vitest", 'from "vitest";'],
		["jest", 'from "@jest/globals";']
	] as const)("writes a unit and an e2e test with the globals of %s imported", async (testRunner, globals) => {
		const result = await new TestRunnerPlugin().generate(makeContext({ testRunner, mainType: "fastify" }));
		const file = (name: string) => result.files.find((f) => f.name === name)?.content ?? "";

		expect(file("app.controller.spec.ts")).toContain(globals);
		expect(file("app.e2e-spec.ts")).toContain(globals);
		expect(file("app.e2e-spec.ts")).toContain("new FastifyAdapter()");
		expect(file("app.e2e-spec.ts")).toContain("await app.getHttpAdapter().getInstance().ready();");
	});
});
