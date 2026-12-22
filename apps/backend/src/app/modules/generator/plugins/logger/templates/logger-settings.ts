import type { LoggerLibrary } from "../../../../../constants/loggers.js";
import type { MetadataDTO } from "../../../dtos/metadata.dto.js";

export const LOGGER_DIR = "src/modules/logger";

/** What each line says, besides its level, time, context, message and the id of the request */
export const LOG_FIELDS = ["requests", "user", "client", "query", "body"] as const;
export type LogField = (typeof LOG_FIELDS)[number];
export const DEFAULT_LOG_FIELDS: readonly LogField[] = ["requests"];

/** Folders of their own for some lines, besides the console that always gets all of them */
export const LOG_FILES = ["all", "errors", "requests", "security", "jobs"] as const;
export type LogFile = (typeof LOG_FILES)[number];

export const LOGGER_EXTENSIONS = ["log-viewer"] as const;
export type LoggerExtension = (typeof LOGGER_EXTENSIONS)[number];

export interface LoggerSettings {
	library: LoggerLibrary;
	fields: readonly LogField[];
	files: readonly LogFile[];
	viewer: boolean;
	swagger: boolean;
	/** Something in the project runs jobs */
	jobs: boolean;
	/** Ends of the paths whose successful requests are not logged, as something calls them every few seconds */
	silentPaths: readonly string[];
}

/** Whether the project writes a line for each request */
export function logsRequests({ logger, moduleOptions }: MetadataDTO): boolean {
	const fields = moduleOptions?.logger?.logFields ?? DEFAULT_LOG_FIELDS;
	return Boolean(logger) && fields.includes("requests");
}
