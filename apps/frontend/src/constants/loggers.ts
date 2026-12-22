import type { NodeVersion } from "./node-versions";

export const loggers = ["pino", "winston", "native"] as const;
export type Logger = (typeof loggers)[number];

/** Owner of the options every logger shares, in `moduleOptions` */
export const loggerOptionsKey = "logger";

export const loggerTitles: Record<Logger, string> = { pino: "Pino", winston: "Winston", native: "NestJS" };

/** Loggers whose packages need a newer Node.js than the oldest LTS */
export const loggerNodeVersions: Partial<Record<Logger, readonly NodeVersion[]>> = { pino: ["22", "24"] };

/** What takes the place of a logger the Node.js version does not run */
export const fallbackLogger: Logger = "winston";

export const isLoggerSupported = (logger: Logger, nodeVersion: string): boolean =>
	loggerNodeVersions[logger]?.includes(nodeVersion as NodeVersion) !== false;

interface SavedSelection {
	modules?: string[];
	logger?: Logger | null;
}

/** Pino was a module before there was a choice of loggers */
export function moveLegacyLogger<T extends SavedSelection>(saved: T): T {
	if (!saved.modules?.includes("pino")) return saved;
	return { ...saved, modules: saved.modules.filter((name) => name !== "pino"), logger: saved.logger ?? "pino" };
}
