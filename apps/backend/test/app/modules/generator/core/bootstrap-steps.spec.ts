import {
	BOOTSTRAP_ORDER,
	type BootstrapStep,
	bootstrapFiles,
	mainTemplate
} from "../../../../../src/app/modules/generator/core/bootstrap-steps.js";
import { gracefulShutdownStep } from "../../../../../src/app/modules/generator/plugins/extra/templates/index.js";

const step = (name: string, order: BootstrapStep["order"], extra: Partial<BootstrapStep> = {}): BootstrapStep => ({
	order,
	file: { name: `${name}.ts`, exports: [`setup${name}`], content: `export function setup${name}() {}` },
	call: `setup${name}(app);`,
	...extra
});

describe("bootstrap steps", () => {
	it("runs the steps in their order, whatever order the plugins added them", () => {
		const { content } = mainTemplate({
			mainType: "express",
			withConfig: false,
			steps: [step("Docs", BOOTSTRAP_ORDER.docs), step("Security", BOOTSTRAP_ORDER.security)]
		});

		expect(content.indexOf("setupSecurity(app);")).toBeLessThan(content.indexOf("setupDocs(app);"));
		expect(content).toContain('import { setupSecurity, setupDocs } from "./bootstrap";');
		expect(content.indexOf("setupDocs(app);")).toBeLessThan(content.indexOf("await app.listen"));
	});

	it("puts the steps that need no app before NestFactory.create, and merges the create options", () => {
		const { content } = mainTemplate({
			mainType: "fastify",
			withConfig: false,
			steps: [
				{ order: BOOTSTRAP_ORDER.helpers, call: "await registerHelpers();", beforeCreate: true },
				{ order: BOOTSTRAP_ORDER.logger, call: "app.useLogger(logger);", createOptions: ["bufferLogs: true"] }
			]
		});

		expect(content.indexOf("await registerHelpers();")).toBeLessThan(content.indexOf("NestFactory.create"));
		expect(content).toContain("new FastifyAdapter(), { bufferLogs: true })");
		expect(content).not.toContain('from "./bootstrap"');
	});

	it("reads the port and prefix from appConfig with the config module", () => {
		const { content } = mainTemplate({ mainType: "express", withConfig: true, steps: [] });

		expect(content).toContain('import { type AppConfig, appConfig } from "./config";');
		expect(content).toContain("const port = config.port;");
	});

	it("writes each setup file once, with an index that exports them", () => {
		const files = bootstrapFiles([
			gracefulShutdownStep("express"),
			step("Security", BOOTSTRAP_ORDER.security),
			step("Security", BOOTSTRAP_ORDER.security)
		]);

		expect(files.map(({ path, name }) => `${path}/${name}`)).toEqual([
			"src/bootstrap/graceful-shutdown.ts",
			"src/bootstrap/Security.ts",
			"src/bootstrap/index.ts"
		]);
		expect(files.at(-1)?.content).toContain('export { gracefulShutdown } from "./graceful-shutdown";');
	});

	it("writes no bootstrap folder when no step has a file", () => {
		expect(bootstrapFiles([{ order: BOOTSTRAP_ORDER.helpers, call: "await registerHelpers();" }])).toEqual([]);
	});
});
