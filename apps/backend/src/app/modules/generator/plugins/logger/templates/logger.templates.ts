import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { BOOTSTRAP_ORDER, type BootstrapStep } from "../../../core/bootstrap-steps.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import { hasLogFiles, logFileTemplates } from "./log-files.templates.js";
import {
	bodyLogTemplate,
	loggerConstantsTemplate,
	logRecordTemplate,
	requestLogTemplate
} from "./log-record.templates.js";
import { viewerFiles } from "./log-viewer.templates.js";
import { LOGGER_DIR, type LoggerSettings } from "./logger-settings.js";

export function loggerConfigNamespace(settings: LoggerSettings): ConfigNamespace {
	const files = hasLogFiles(settings);
	return {
		name: "logger",
		validators: ["IsIn", "IsOptional", ...when(files, "IsString"), ...when(files, "IsNumberString")],
		imports: ['import { LOG_LEVELS } from "@/modules/logger/logger.constants";'],
		environment: [
			`  @IsOptional()
  @IsIn(["", ...LOG_LEVELS])
  public LOG_LEVEL?: string;`,
			...when(
				files,
				`  @IsOptional()
  @IsString()
  public LOG_DIR?: string;`,
				`  @IsOptional()
  @IsNumberString()
  public LOG_KEEP_DAYS?: string;`
			)
		].join("\n\n"),
		config: ["level: env.LOG_LEVEL", ...when(files, "directory: env.LOG_DIR", "keepDays: env.LOG_KEEP_DAYS")].join(
			",\n  "
		)
	};
}

const pinoOptionsTemplate = (files: boolean): GeneratedFile => ({
	name: "pino.options.ts",
	path: LOGGER_DIR,
	content: `
import type { Params } from "nestjs-pino";
import pino from "pino";
${files ? 'import { logFilesStream } from "./log-files";\n' : ""}import { contextFields, enabledLevels, isProduction, redact, serializeError } from "./log-record";

/** The level pino has for the "verbose" of NestJS */
const PINO_VERBOSE = "trace";

function consoleStream(): pino.DestinationStream {
  return isProduction()
    ? pino.destination(1)
    : pino.transport({
        target: "pino-pretty",
        options: { singleLine: true, messageKey: "message", customLevels: "verbose:10", useOnlyCustomProps: false }
      });
}

export function pinoOptions(): Params {
  const lowest = enabledLevels().at(-1);
  const level = lowest === "verbose" ? PINO_VERBOSE : (lowest ?? "silent");
  return {
    // The request context already gives each line its id, and request-log.ts writes the line of the request
    forRoutes: [],
    pinoHttp: [
      {
        level,
        base: undefined,
        messageKey: "message",
        timestamp: pino.stdTimeFunctions.isoTime,
        mixin: contextFields,
        formatters: {
          level: (label) => ({ level: label === PINO_VERBOSE ? "verbose" : label }),
          log: ({ err, ...fields }) => ({
            ...(redact(fields) as Record<string, unknown>),
            ...(err !== undefined && { error: err instanceof Error ? serializeError(err) : redact(err) })
          })
        },
        hooks: {
          // Every line gets a message, and the error that comes after it, which pino would drop
          logMethod(args, method) {
            const [first, ...rest] = args as unknown[];
            if (typeof first !== "object" || first === null) {
              method.apply(this, args);
              return;
            }
            const { message, err, ...fields } = first as Record<string, unknown>;
            const error = err ?? rest.find((item) => item instanceof Error);
            const text = [rest[0], message, (error as Error | undefined)?.message].find((item) => typeof item === "string");
            method.call(this, { ...fields, err: error }, text ?? "");
          }
        }
      },
      ${
				files
					? `lowest
        ? pino.multistream([
            { level: PINO_VERBOSE, stream: consoleStream() },
            { level: PINO_VERBOSE, stream: logFilesStream }
          ])
        : pino.destination(1)`
					: "lowest ? consoleStream() : pino.destination(1)"
			}
    ]
  };
}
`.trim()
});

const winstonTemplate = (files: boolean): GeneratedFile => ({
	name: "app-logger.ts",
	path: LOGGER_DIR,
	content: `
import type { LoggerService } from "@nestjs/common";
import { WinstonModule } from "nest-winston";
import winston from "winston";
${files ? 'import { logFilesStream } from "./log-files";\n' : ""}import { createRecord, enabledLevels, isProduction, type LogRecord } from "./log-record";
import { LOG_LEVELS, type LogLevel } from "./logger.constants";

const { format, transports } = winston;

const COLORS: Record<LogLevel, string> = {
  fatal: "magenta",
  error: "red",
  warn: "yellow",
  info: "green",
  debug: "blue",
  verbose: "cyan"
};

/** What winston received becomes the line every library writes */
const asRecord = format(({ level, message, context, stack, error, ...fields }) => {
  const [trace] = [stack].flat();
  // nest-winston takes the context of fatal() for a stack
  const isContext = typeof trace === "string" && !trace.includes("\\n");
  const record = createRecord({
    level: level as LogLevel,
    message,
    context: (context ?? (isContext ? trace : undefined)) as string | undefined,
    cause: error ?? (isContext ? undefined : trace),
    fields
  });
  // Winston finds the level of a line by this symbol
  return { ...record, [Symbol.for("level")]: level };
});

const readable = format.combine(
  format.colorize({ colors: COLORS }),
  format.printf((info) => {
    const { time, level, context, message, error, ...fields } = info as unknown as LogRecord;
    const details = JSON.stringify(fields);
    const head = \`\${new Date(time).toLocaleTimeString()} \${level} \${context ? \`[\${context}] \` : ""}\${message}\`;
    return \`\${head}\${details === "{}" ? "" : \` \${details}\`}\${error?.stack ? \`\\n\${error.stack}\` : ""}\`;
  })
);

/** The logger of the application, from its first line: main.ts gives it to NestFactory.create() */
export function createAppLogger(): LoggerService {
  const lowest = enabledLevels().at(-1);
  return WinstonModule.createLogger({
    instance: winston.createLogger({
      levels: Object.fromEntries(LOG_LEVELS.map((level, index) => [level, index])),
      level: lowest ?? "fatal",
      silent: lowest === undefined,
      format: asRecord(),
      transports: [
        new transports.Console({ format: isProduction() ? format.json() : readable })${
					files ? ",\n        new transports.Stream({ stream: logFilesStream, format: format.json() })" : ""
				}
      ]
    })
  });
}
`.trim()
});

const nativeTemplate = (files: boolean): GeneratedFile => ({
	name: "app-logger.ts",
	path: LOGGER_DIR,
	content: `
import { ConsoleLogger, type LogLevel as NestLogLevel } from "@nestjs/common";
${files ? 'import { writeToFiles } from "./log-files";\n' : ""}import { createRecord, enabledLevels, isProduction, type LogRecord } from "./log-record";
import type { LogLevel } from "./logger.constants";

const toNestLevel = (level: LogLevel): NestLogLevel => (level === "info" ? "log" : level);

/** The fields of a line after its message, for who reads it in the terminal */
function readable({ message, error, time, level, context, ...fields }: LogRecord): string {
  const details = JSON.stringify(fields);
  const stack = error?.stack ? \`\\n\${error.stack}\` : "";
  return \`\${message}\${details === "{}" ? "" : \` \${details}\`}\${stack}\`;
}

/** The logger of NestJS, writing JSON in production */
class AppLogger extends ConsoleLogger {
  public constructor() {
    // With json, the stack of an error comes here instead of being printed on its own
    super({ json: true, colors: !isProduction(), logLevels: enabledLevels().map(toNestLevel) });
  }

  protected override printMessages(
    messages: unknown[],
    context?: string,
    logLevel: NestLogLevel = "log",
    stream: "stdout" | "stderr" = "stdout",
    stack?: unknown
  ): void {
    const causes = messages.slice(1).filter((item) => item instanceof Error);
    for (const message of messages.filter((item) => !causes.includes(item as Error))) {
      const record = createRecord({
        level: logLevel === "log" ? "info" : logLevel,
        message,
        context,
        cause: causes[0] ?? stack
      });
      this.write(record, logLevel, stream);
    }
  }

  private write(record: LogRecord, logLevel: NestLogLevel, stream: "stdout" | "stderr"): void {
    const line = \`\${JSON.stringify(record)}\\n\`;${files ? "\n    writeToFiles(line);" : ""}
    if (isProduction()) {
      process[stream].write(line);
      return;
    }
    process[stream].write(
      this.formatMessage(
        logLevel,
        readable(record),
        this.formatPid(process.pid),
        logLevel.toUpperCase().padStart(7, " "),
        this.formatContext(record.context ?? ""),
        this.updateAndGetTimestampDiff()
      )
    );
  }
}

/** The logger of the application, from its first line: main.ts gives it to NestFactory.create() */
export const createAppLogger = (): ConsoleLogger => new AppLogger();
`.trim()
});

function moduleTemplate({ library, fields, viewer }: LoggerSettings): GeneratedFile {
	const pino = library === "pino";
	const body = fields.includes("body");
	const imports = [
		'import { Module } from "@nestjs/common";',
		...when(body, 'import { APP_INTERCEPTOR } from "@nestjs/core";'),
		...when(pino, 'import { LoggerModule } from "nestjs-pino";'),
		...when(body, 'import { BodyLogInterceptor } from "./body-log.interceptor";'),
		...when(
			viewer,
			'import { LogReader } from "./log-reader";',
			'import { LogViewerController } from "./log-viewer.controller";',
			'import { LogViewerGuard } from "./log-viewer.guard";'
		),
		...when(pino, 'import { pinoOptions } from "./pino.options";')
	];
	const providers = [
		...when(body, "{ provide: APP_INTERCEPTOR, useClass: BodyLogInterceptor }"),
		...when(viewer, "LogReader", "LogViewerGuard")
	];
	const entries = [
		...when(pino, "imports: [LoggerModule.forRootAsync({ useFactory: pinoOptions })]"),
		...when(viewer, "controllers: [LogViewerController]"),
		...when(providers.length > 0, `providers: [${providers.join(", ")}]`)
	];
	return {
		name: "logger.module.ts",
		path: LOGGER_DIR,
		content: `
${imports.join("\n")}

@Module({
  ${entries.join(",\n  ")}
})
export class AppLoggerModule {}
`.trim()
	};
}

/** Pino and the options that add providers need a module; the other loggers exist before the application */
export const hasLoggerModule = ({ library, fields, viewer }: LoggerSettings): boolean =>
	library === "pino" || viewer || fields.includes("body");

export function loggerFiles(settings: LoggerSettings): GeneratedFile[] {
	const files = hasLogFiles(settings);
	const libraries = { pino: pinoOptionsTemplate, winston: winstonTemplate, native: nativeTemplate };
	return [
		loggerConstantsTemplate,
		logRecordTemplate(settings),
		libraries[settings.library](files),
		...when(settings.fields.includes("requests"), requestLogTemplate(settings)),
		...when(settings.fields.includes("body"), bodyLogTemplate),
		...logFileTemplates(settings),
		...when(settings.viewer, ...viewerFiles(settings)),
		...when(hasLoggerModule(settings), moduleTemplate(settings))
	];
}

/** The lines of the startup wait for pino, which only exists after the modules; the others are there before them */
export const loggerStep = ({ library }: LoggerSettings): BootstrapStep =>
	library === "pino"
		? {
				order: BOOTSTRAP_ORDER.logger,
				createOptions: ["bufferLogs: true"],
				imports: ['import { Logger as PinoLogger } from "nestjs-pino";'],
				call: "app.useLogger(app.get(PinoLogger));"
			}
		: {
				order: BOOTSTRAP_ORDER.logger,
				createOptions: ["logger: createAppLogger()"],
				imports: ['import { createAppLogger } from "./modules/logger/app-logger";']
			};

export function loggerUsage(settings: LoggerSettings): UsageNote {
	const files = hasLogFiles(settings);
	return {
		title: "Logs",
		text: [
			"Use the `Logger` of NestJS. An object with `message` becomes fields of the line, and passwords, tokens and cookies in them are hidden. `LOG_LEVEL` chooses how much is written.",
			...when(
				files,
				"Besides the console, lines go to the files of `src/modules/logger/log-routes.ts`, one per day, kept for `LOG_KEEP_DAYS`. A route of your own sends a context to another file or folder. Each instance of the application has its files: with more than one, prefer a log collector that reads the console."
			),
			...when(settings.viewer, "Read them at `/api/logs`, with the user and password of `LOG_VIEWER_*` in `.env`.")
		].join(" "),
		code: `
import { Injectable, Logger } from "@nestjs/common";

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger("Payments");

  public charge(orderId: string, amount: number): void {
    this.logger.log({ message: "Order charged", orderId, amount });
  }
}`
	};
}
