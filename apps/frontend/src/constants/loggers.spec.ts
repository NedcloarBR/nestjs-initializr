import { isLoggerSupported, moveLegacyLogger } from "./loggers";
import { findMissingRequirements, moduleOptions, resolveModuleOptions } from "./module-options";

const context = { docker: true, mainType: "fastify", nodeVersion: "24", modules: [] as string[] } as const;

describe("loggers", () => {
	it("turns the pino module of old configs into the logger", () => {
		expect(moveLegacyLogger({ modules: ["pino", "config"] })).toEqual({ modules: ["config"], logger: "pino" });
		expect(moveLegacyLogger({ modules: ["config"], logger: null })).toEqual({ modules: ["config"], logger: null });
	});

	it("leaves pino out of Node.js 20", () => {
		expect(isLoggerSupported("pino", "20")).toBe(false);
		expect(isLoggerSupported("pino", "22")).toBe(true);
		expect(isLoggerSupported("winston", "20")).toBe(true);
	});

	it("sends its options only when a logger is chosen", () => {
		expect(resolveModuleOptions([], {}, { ...context, logger: null })).toBeUndefined();
		expect(resolveModuleOptions([], {}, { ...context, logger: "native" })).toEqual({
			logger: { logFields: ["requests"], logFiles: [], extensions: [] }
		});
	});

	it("drops the viewer when there is no file to read", () => {
		const resolve = (logFiles: string[]) => {
			const values = { logger: { logFiles, extensions: ["log-viewer"] } };
			return resolveModuleOptions([], values, { ...context, logger: "pino", moduleOptions: values })?.logger.extensions;
		};

		expect(resolve([])).toEqual([]);
		expect(resolve(["errors"])).toEqual(["log-viewer"]);
	});

	it("offers the logs of OpenTelemetry with the loggers it reads", () => {
		const logs = moduleOptions.opentelemetry?.[0].choices.find(({ value }) => value === "logs");
		if (!logs) throw new Error("no logs choice");

		expect(findMissingRequirements(logs, { ...context, logger: "winston" })).toEqual([]);
		expect(findMissingRequirements(logs, { ...context, logger: "native" })).toEqual(["logger"]);
	});
});
