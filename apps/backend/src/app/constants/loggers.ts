export const LOGGERS = ["pino", "winston", "native"] as const;
export type LoggerLibrary = (typeof LOGGERS)[number];

/** Name of the plugin behind every logger, and of its options in `moduleOptions` */
export const LOGGER_PLUGIN = "logger";
