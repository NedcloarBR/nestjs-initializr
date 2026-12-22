import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import { LOGGER_DIR, type LoggerSettings } from "./logger-settings.js";

export const loggerConstantsTemplate: GeneratedFile = {
	name: "logger.constants.ts",
	path: LOGGER_DIR,
	content: `
/** From the most to the least serious: LOG_LEVEL keeps its own level and those before it */
export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "verbose"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Contexts the project itself writes with: \`new Logger(LogContext.Security)\` */
export const LogContext = {
  Requests: "Requests",
  Security: "Security",
  Jobs: "Jobs"
} as const;
`.trim()
};

/** The one format of every library: what reads the lines (files, viewer, collectors) does not depend on the choice */
export function logRecordTemplate({ fields, library, jobs }: LoggerSettings): GeneratedFile {
	const user = fields.includes("user");
	return {
		name: "log-record.ts",
		path: LOGGER_DIR,
		content: `
import { requestContext } from "@/modules/context/request-context";
import { LOG_LEVELS, type LogLevel } from "./logger.constants";

/** A line of the log, the same in the console, in the files and whatever the library */
export interface LogRecord {
  time: string;
  level: LogLevel;
  context?: string;
  message: string;
  requestId?: string;${user ? "\n  userId?: string;" : ""}${jobs ? "\n  job?: string;" : ""}
  error?: { name?: string; message: string; stack?: string };
  [field: string]: unknown;
}

const SENSITIVE_NAME = /password|passwd|secret|authorization|cookie|token$|api[-_]?key|card[-_]?number|cvv/i;
const HIDDEN = "[hidden]";
const MAX_DEPTH = 6;
const MAX_ITEMS = 50;

/** LOG_LEVEL, or info in production, nothing in tests and debug while developing */
export function enabledLevels(): LogLevel[] {
  const { NODE_ENV, LOG_LEVEL } = process.env;
  if (NODE_ENV === "test" && !LOG_LEVEL) return [];
  const fallback = NODE_ENV === "production" ? "info" : "debug";
  const lowest = LOG_LEVELS.find((level) => level === LOG_LEVEL) ?? fallback;
  return LOG_LEVELS.slice(0, LOG_LEVELS.indexOf(lowest) + 1);
}

/** JSON for log collectors in production, readable lines while developing */
export const isProduction = (): boolean => process.env.NODE_ENV === "production";

export function serializeError({ name, message, stack }: Error): LogRecord["error"] {
  return { name, message, stack };
}

const hasToJson = (value: object): value is { toJSON: () => unknown } =>
  typeof (value as { toJSON?: unknown }).toJSON === "function";

/** A copy without passwords, tokens and cookies, and short enough for a line. Text inside a message is not checked */
export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === "bigint") return value.toString();
  if (typeof value !== "object" || value === null || value instanceof Date) return value;
  if (value instanceof Error) return serializeError(value);
  if (ArrayBuffer.isView(value)) return "[binary]";
  if (depth === MAX_DEPTH) return "[...]";
  if (Array.isArray(value)) return value.slice(0, MAX_ITEMS).map((item) => redact(item, depth + 1));
  if (hasToJson(value)) return redact(value.toJSON(), depth + 1);
  return Object.fromEntries(
    Object.entries(value).map(([name, item]) => [name, SENSITIVE_NAME.test(name) ? HIDDEN : redact(item, depth + 1)])
  );
}

/** What the request or job that is running adds to its lines */
export function contextFields(): Pick<LogRecord, "requestId"${user ? ' | "userId"' : ""}${jobs ? ' | "job"' : ""}> {
  const context = requestContext();
  if (!context.isActive()) return {};
  return {
    requestId: context.getId(),${user ? '\n    userId: context.get("userId"),' : ""}${jobs ? '\n    job: context.get("job")' : ""}
  };
}
${
	library === "pino"
		? ""
		: `
interface Entry {
  level: LogLevel;
  message: unknown;
  context?: string;
  /** Error or stack given with the message */
  cause?: unknown;
  fields?: Record<string, unknown>;
}

function describeCause(cause: unknown, message: string): LogRecord["error"] {
  if (cause instanceof Error) return serializeError(cause);
  return typeof cause === "string" && cause ? { message, stack: cause } : undefined;
}

/** \`logger.log({ message, ...fields })\` becomes fields of the line, which the files and the viewer can filter by */
export function createRecord({ level, message, context, cause, fields }: Entry): LogRecord {
  const time = new Date().toISOString();
  const base = { time, level, context, ...contextFields() };
  if (message instanceof Error) {
    return { ...base, message: message.message, error: serializeError(message) };
  }
  if (typeof message === "object" && message !== null && !Array.isArray(message)) {
    const { message: text, ...rest } = message as Record<string, unknown>;
    return createRecord({ level, message: text ?? "", context, cause, fields: { ...rest, ...fields } });
  }
  const text = typeof message === "string" ? message : (JSON.stringify(redact(message)) ?? "");
  return { ...base, message: text, ...(redact(fields ?? {}) as object), error: describeCause(cause, text) };
}
`
}`.trim()
	};
}

export function requestLogTemplate({ fields, silentPaths }: LoggerSettings): GeneratedFile {
	const client = fields.includes("client");
	const query = fields.includes("query");
	const body = fields.includes("body");
	const extras = [
		...when(query, "query: search ? redact(Object.fromEntries(new URLSearchParams(search))) : undefined"),
		...when(client, "ip: request.ip ?? request.socket.remoteAddress", 'userAgent: request.headers["user-agent"]'),
		...when(body, 'body: context.get("body")')
	];
	const silent = silentPaths.length > 0;
	return {
		name: "request-log.ts",
		path: LOGGER_DIR,
		content: `
import { AsyncResource } from "node:async_hooks";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Logger } from "@nestjs/common";
${body ? 'import { requestContext } from "@/modules/context/request-context";\n' : ""}${query ? 'import { redact } from "./log-record";\n' : ""}import { LogContext } from "./logger.constants";

const logger = new Logger(LogContext.Requests);
${silent ? `\n/** Called every few seconds: logged only when something goes wrong */\nconst SILENT_PATHS = [${silentPaths.map((path) => JSON.stringify(path)).join(", ")}];\n` : ""}
/** What the platforms add to the request of Node.js */
type PlatformRequest = IncomingMessage & { originalUrl?: string${client ? "; ip?: string" : ""} };

function levelOf(status: number): "log" | "warn" | "error" {
  if (status >= 500) return "error";
  return status >= 400 ? "warn" : "log";
}

/** One line when the answer is sent${query ? "" : ". The query string stays out: it may carry tokens"} */
export function logWhenDone(request: PlatformRequest, response: ServerResponse): void {
  const startedAt = performance.now();
  const [path${query ? ", search" : ""}] = (request.originalUrl ?? request.url ?? "/").split("?");

  const write = (): void => {
    const { method = "GET" } = request;
    const status = response.statusCode;
    const aborted = !response.writableFinished;
${silent ? "    if (status < 400 && SILENT_PATHS.some((silent) => path.endsWith(silent))) return;\n" : ""}
    const duration = Math.round(performance.now() - startedAt);${body ? "\n    const context = requestContext();" : ""}
    logger[levelOf(status)]({
      message: \`\${method} \${path} \${aborted ? "aborted by the client" : status} in \${duration} ms\`,
      method,
      path,
      status,
      duration${extras.map((extra) => `,\n      ${extra}`).join("")}
    });
  };
  // Keeps the context of the request: the event comes from the socket
  response.once("close", AsyncResource.bind(write));
}
`.trim()
	};
}

/** The body is only known after the platform parses it, which is later than the middleware */
export const bodyLogTemplate: GeneratedFile = {
	name: "body-log.interceptor.ts",
	path: LOGGER_DIR,
	content: `
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";
import { requestContext } from "@/modules/context/request-context";
import { redact } from "./log-record";

const MAX_BODY_LENGTH = 2000;

function shorten(body: unknown): unknown {
  const hidden = redact(body);
  const text = JSON.stringify(hidden) ?? "";
  return text.length > MAX_BODY_LENGTH ? \`\${text.slice(0, MAX_BODY_LENGTH)}...\` : hidden;
}

/** Keeps the body for the line of the request, without passwords and tokens. Personal data in it is logged */
@Injectable()
export class BodyLogInterceptor implements NestInterceptor {
  public intercept(execution: ExecutionContext, next: CallHandler): Observable<unknown> {
    const context = requestContext();
    if (execution.getType() === "http" && context.isActive()) {
      const { body } = execution.switchToHttp().getRequest<{ body?: unknown }>();
      if (body) context.set("body", shorten(body));
    }
    return next.handle();
  }
}
`.trim()
};
