import "reflect-metadata";
import { LOGGERS } from "../../../../../../src/app/constants/loggers.js";
import { generateProject } from "../../../../../helpers/generate-project.js";

const packageJson = { name: "app", nodeVersion: "24", description: "" } as const;
const DIR = "src/modules/logger";

describe("LoggerPlugin", () => {
	it("leaves the project with the plain logger of NestJS when none is chosen", async () => {
		const { paths, file } = await generateProject({ packageJson });

		expect(paths.some((path) => path.startsWith(DIR))).toBe(false);
		expect(file("src/main.ts")).not.toContain("createAppLogger");
	});

	it.each(LOGGERS)("installs only the packages of %s", async (logger) => {
		const { errors, packages } = await generateProject({ logger, packageJson });
		const expected = {
			pino: ["nestjs-pino", "pino", "pino-http", "pino-pretty"],
			winston: ["nest-winston", "winston"],
			native: []
		};

		expect(errors).toEqual([]);
		expect(packages.filter((name) => /pino|winston/.test(name)).sort()).toEqual(expected[logger]);
		expect(packages).toContain("nestjs-cls");
	});

	it("gives winston and the native logger to NestFactory, so they write the startup too", async () => {
		for (const logger of ["winston", "native"] as const) {
			const { file } = await generateProject({ logger, packageJson });
			expect(file("src/main.ts")).toContain("{ logger: createAppLogger() }");
		}
		const { file } = await generateProject({ logger: "pino", packageJson });
		expect(file("src/main.ts")).toContain("{ bufferLogs: true }");
		expect(file("src/main.ts")).toContain("app.useLogger(app.get(PinoLogger));");
	});

	it.each(LOGGERS)("writes the same files whatever the library (%s)", async (logger) => {
		const { file, paths } = await generateProject({
			logger,
			modules: ["authentication", "schedule", "health"],
			nestVersion: "12",
			packageJson,
			moduleOptions: {
				logger: {
					logFields: ["requests", "user", "client", "query", "body"],
					logFiles: ["all", "errors", "requests", "security", "jobs"],
					extensions: ["log-viewer"]
				}
			}
		});

		for (const name of ["app", "errors", "requests", "security", "jobs"]) {
			expect(file(`${DIR}/log-routes.ts`)).toContain(`name: "${name}"`);
		}
		expect(file(`${DIR}/${logger === "pino" ? "pino.options" : "app-logger"}.ts`)).toContain('from "./log-files"');
		expect(file(`${DIR}/log-record.ts`)).toContain('userId: context.get("userId")');
		expect(file(`${DIR}/request-log.ts`)).toContain('SILENT_PATHS = ["/health", "/logs"]');
		expect(file("src/modules/context/context.module.ts")).toContain("logWhenDone(request, response)");
		expect(file("src/modules/auth/session-auth.provider.ts")).toContain("identifyUser(session.userId)");
		expect(file("src/modules/auth/credentials.service.ts")).toContain("new Logger(LogContext.Security)");
		expect(file("src/common/decorators/scheduled-job.decorator.ts")).toContain("InContext(name)");
		expect(paths).toContain(`${DIR}/body-log.interceptor.ts`);
	});

	it("closes the viewer behind a password and keeps it open to the sign-in guard", async () => {
		const { file } = await generateProject({
			logger: "native",
			modules: ["authentication", "swagger"],
			nestVersion: "12",
			packageJson,
			moduleOptions: { logger: { logFiles: ["all"], extensions: ["log-viewer"] } }
		});

		const controller = file(`${DIR}/log-viewer.controller.ts`);
		expect(controller).toContain("@UseGuards(LogViewerGuard)");
		expect(controller).toContain("@Public()");
		expect(controller).toContain("@ApiExcludeController()");
		expect(file(".env")).toMatch(/LOG_VIEWER_PASSWORD=.+/);
	});

	it("writes nothing about files, requests or the viewer when they are off", async () => {
		const { file, paths } = await generateProject({
			logger: "native",
			docker: true,
			packageJson,
			moduleOptions: { logger: { logFields: [], logFiles: [], extensions: [] } }
		});

		expect(paths.filter((path) => path.startsWith(DIR)).sort()).toEqual([
			`${DIR}/app-logger.ts`,
			`${DIR}/log-record.ts`,
			`${DIR}/logger.constants.ts`
		]);
		expect(file(".env")).not.toContain("LOG_DIR");
		expect(file("docker-compose.yml")).not.toContain("app-logs");
		expect(file("src/modules/context/context.module.ts")).not.toContain("logWhenDone");
	});

	it("keeps the files in a volume, as the container is read-only", async () => {
		const { file } = await generateProject({
			logger: "winston",
			docker: true,
			packageJson,
			moduleOptions: { logger: { logFiles: ["errors"] } }
		});

		expect(file("docker-compose.yml")).toContain("app-logs:/usr/src/app/logs");
	});

	it("validates LOG_LEVEL with the config module", async () => {
		const { file } = await generateProject({ logger: "pino", modules: ["config"], packageJson });

		expect(file("src/config/logger.config.ts")).toContain('@IsIn(["", ...LOG_LEVELS])');
	});

	it("sends the logs of winston to OpenTelemetry", async () => {
		const { packages } = await generateProject({
			logger: "winston",
			modules: ["opentelemetry"],
			packageJson,
			moduleOptions: { opentelemetry: { signals: ["logs"] } }
		});

		expect(packages).toContain("@opentelemetry/winston-transport");
	});
});
