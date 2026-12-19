import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { LOGGER_PLUGIN } from "../../../../constants/loggers.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import { runsJobs } from "../schedule/generated-jobs.js";
import {
	DEFAULT_LOG_FIELDS,
	hasLogFiles,
	hasLoggerModule,
	LOG_FIELDS,
	LOG_FILES,
	LOGGER_DIR,
	LOGGER_EXTENSIONS,
	type LogField,
	type LogFile,
	type LoggerExtension,
	type LoggerSettings,
	loggerConfigNamespace,
	loggerFiles,
	loggerStep,
	loggerUsage,
	viewerEnvironment
} from "./templates/index.js";

const REQUEST_LINES = { module: LOGGER_PLUGIN, name: "logFields", values: ["requests"] } as const;

/**
 * Logger Plugin - Pino, Winston or the logger of NestJS, one at a time (`logger` in the metadata)
 *
 * The three write the same JSON lines, so the files, their viewer and the fields do not depend on the library.
 * The ids of the lines come from the request context (cls plugin)
 */
@Plugin({
	name: LOGGER_PLUGIN,
	displayName: "Logger",
	description: "Logs of the application and of each request, with files by subject and a page to read them",
	priority: 400,
	options: {
		logFields: {
			multiple: true,
			optional: true,
			values: LOG_FIELDS,
			default: DEFAULT_LOG_FIELDS,
			requires: {
				user: { modules: ["authentication"] },
				client: { option: REQUEST_LINES },
				query: { option: REQUEST_LINES },
				body: { option: REQUEST_LINES }
			}
		},
		logFiles: {
			multiple: true,
			optional: true,
			values: LOG_FILES,
			default: [],
			requires: {
				requests: { option: REQUEST_LINES },
				security: { modules: ["authentication", "throttler"], option: REQUEST_LINES },
				jobs: { modules: ["schedule", "bullmq"] }
			}
		},
		extensions: {
			multiple: true,
			optional: true,
			values: LOGGER_EXTENSIONS,
			default: [],
			// The page reads the files
			requires: { "log-viewer": { option: { module: LOGGER_PLUGIN, name: "logFiles", values: LOG_FILES } } }
		}
	}
})
export class LoggerPlugin extends BasePlugin {
	shouldActivate({ metadata }: GeneratorContext): boolean {
		return Boolean(metadata.logger);
	}

	protected onGenerate(): void {
		const { loggerLibrary: library } = this;
		if (!library) return;
		const viewer = this.getOption<LoggerExtension[]>("extensions").includes("log-viewer");
		const settings: LoggerSettings = {
			library,
			fields: this.getOption<LogField[]>("logFields"),
			files: this.getOption<LogFile[]>("logFiles"),
			viewer,
			swagger: this.hasModule("swagger"),
			jobs: runsJobs(this.ctx.metadata),
			silentPaths: [...(this.hasModule("health") ? ["/health"] : []), ...(viewer ? ["/logs"] : [])]
		};

		this.addLibrary(settings);
		this.setupEnv(settings);
		for (const file of loggerFiles(settings)) this.createFile(file.name, file.path, file.content);
		this.addBootstrapStep(loggerStep(settings));
		this.addUsage(loggerUsage(settings));
		if (hasLoggerModule(settings)) {
			this.setConstants({ import: "AppLoggerModule", from: `${LOGGER_DIR}/logger.module` });
		}
	}

	private addLibrary({ library }: LoggerSettings): void {
		if (library === "pino") {
			this.addPkg("nestjs-pino");
			this.addPkg("pino");
			this.addPkg("pino-http");
			this.addDevPkg("pino-pretty");
		}
		if (library === "winston") {
			this.addPkg("nest-winston");
			this.addPkg("winston");
		}
	}

	private setupEnv(settings: LoggerSettings): void {
		this.appendEnv(["LOG_LEVEL="], "fatal, error, warn, info, debug or verbose. Empty: info in production, else debug");
		if (hasLogFiles(settings)) {
			this.appendEnv(["LOG_DIR=logs", "LOG_KEEP_DAYS=14"], "Log files, one per day for each route of log-routes.ts");
			this.addDocker({ dataFolders: ["logs"] });
		}
		if (settings.viewer) {
			this.appendEnv(
				viewerEnvironment(randomSecret("log-viewer")),
				"Basic auth of the page that reads the logs, at /logs"
			);
		}
		if (this.withConfig) this.addConfigNamespace(loggerConfigNamespace(settings));
	}
}
