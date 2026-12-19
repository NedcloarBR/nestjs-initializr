import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import { LOGGER_DIR, type LogFile, type LoggerSettings } from "./logger-settings.js";

const ROUTES: Record<LogFile, string> = {
	all: '{ name: "app", accepts: () => true }',
	errors: '{ name: "errors", accepts: ({ level }) => level === "error" || level === "fatal" }',
	requests: '{ name: "requests", accepts: ({ context }) => context === LogContext.Requests }',
	security: `// Sign-ins and password changes, and the requests that were refused
  {
    name: "security",
    accepts: ({ context, status }) =>
      context === LogContext.Security || (context === LogContext.Requests && REFUSED.includes(Number(status)))
  }`,
	jobs: '{ name: "jobs", accepts: ({ job }) => job !== undefined }'
};

export function logRoutesTemplate({ files }: LoggerSettings): GeneratedFile {
	const usesContext = files.includes("requests") || files.includes("security");
	return {
		name: "log-routes.ts",
		path: LOGGER_DIR,
		content: `
import type { LogRecord } from "./log-record";
${usesContext ? 'import { LogContext } from "./logger.constants";\n' : ""}
export interface LogRoute {
  /** The files are <name>-<day>.log */
  name: string;
  accepts: (record: LogRecord) => boolean;
  /** Another folder, such as a mounted disk; LOG_DIR without it */
  directory?: string;
}
${files.includes("security") ? "\n/** 401, 403 and 429: not signed in, not allowed, too many attempts */\nconst REFUSED = [401, 403, 429];\n" : ""}
/**
 * Where each line is written besides the console, which gets all of them. A line goes to every route that accepts it.
 * For a place of its own, add a route by context and log with it:
 *
 *   { name: "payments", accepts: ({ context }) => context === "Payments" }
 *   new Logger("Payments").log({ message: "Charged", orderId })
 */
export const LOG_ROUTES: readonly LogRoute[] = [
  ${files.map((file) => ROUTES[file]).join(",\n  ")}
];
`.trim()
	};
}

export const logFilesTemplate: GeneratedFile = {
	name: "log-files.ts",
	path: LOGGER_DIR,
	content: `
import { closeSync, fstatSync, mkdirSync, openSync, readdirSync, rmSync, writeSync } from "node:fs";
import { join } from "node:path";
import { Writable } from "node:stream";
import type { LogRecord } from "./log-record";
import { LOG_ROUTES, type LogRoute } from "./log-routes";

const DEFAULT_KEEP_DAYS = 14;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** Per route: a flood of lines erases the oldest files instead of filling the disk */
const MAX_FILES = 50;
const RETRY_DELAY_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface LogFileInfo {
  name: string;
  path: string;
  day: string;
  /** A day has more than one file when the first gets too big */
  part: number;
}

const directoryOf = (route: LogRoute): string => route.directory ?? (process.env.LOG_DIR || "logs");

/** Files of a route, the newest first */
export function listLogFiles(route: LogRoute): LogFileInfo[] {
  const directory = directoryOf(route);
  const pattern = new RegExp(\`^\${route.name}-(\\\\d{4}-\\\\d{2}-\\\\d{2})(?:\\\\.(\\\\d+))?\\\\.log$\`);
  let names: string[];
  try {
    names = readdirSync(directory);
  } catch {
    return [];
  }
  return names
    .flatMap((name) => {
      const match = pattern.exec(name);
      return match ? [{ name, path: join(directory, name), day: match[1], part: Number(match[2] ?? 0) }] : [];
    })
    .sort((a, b) => b.day.localeCompare(a.day) || b.part - a.part);
}

/** The file being written by a route: a new one each day, or when it gets too big */
class LogFileWriter {
  private descriptor?: number;
  private day = "";
  private bytes = 0;
  private pausedUntil = 0;

  public constructor(private readonly route: LogRoute) {}

  /** Synchronous on purpose: the last lines before a crash are the ones that matter */
  public append(line: string, day: string): void {
    if (Date.now() < this.pausedUntil) return;
    try {
      if (this.descriptor === undefined || day !== this.day || this.bytes >= MAX_FILE_BYTES) this.open(day);
      if (this.descriptor !== undefined) this.bytes += writeSync(this.descriptor, line);
    } catch (error) {
      // A full or read-only disk must not stop the application, and the console still has the lines
      this.pausedUntil = Date.now() + RETRY_DELAY_MS;
      this.close();
      console.error(\`Log files of "\${this.route.name}" are paused for a minute:\`, error);
    }
  }

  private open(day: string): void {
    const isFull = day === this.day && this.bytes >= MAX_FILE_BYTES;
    this.close();
    const directory = directoryOf(this.route);
    mkdirSync(directory, { recursive: true });
    const last = listLogFiles(this.route).find((file) => file.day === day)?.part ?? 0;
    const part = isFull ? last + 1 : last;
    this.descriptor = openSync(join(directory, \`\${this.route.name}-\${day}\${part ? \`.\${part}\` : ""}.log\`), "a", 0o640);
    this.bytes = fstatSync(this.descriptor).size;
    this.day = day;
    this.removeOld();
  }

  private close(): void {
    if (this.descriptor !== undefined) closeSync(this.descriptor);
    this.descriptor = undefined;
  }

  private removeOld(): void {
    const keepDays = Number(process.env.LOG_KEEP_DAYS) || DEFAULT_KEEP_DAYS;
    const oldest = new Date(Date.now() - keepDays * DAY_MS).toISOString().slice(0, 10);
    for (const [index, file] of listLogFiles(this.route).entries()) {
      if (file.day < oldest || index >= MAX_FILES) rmSync(file.path, { force: true });
    }
  }
}

const writers = LOG_ROUTES.map((route) => ({ route, file: new LogFileWriter(route) }));

/** Receives each line as JSON and writes it to the routes that accept it */
export function writeToFiles(line: string): void {
  const record = JSON.parse(line) as LogRecord;
  for (const { route, file } of writers) {
    if (route.accepts(record)) file.append(line, record.time.slice(0, 10));
  }
}

export const logFilesStream = new Writable({
  decodeStrings: false,
  write(line: string | Buffer, _encoding, done) {
    writeToFiles(line.toString());
    done();
  }
});
`.trim()
};

export const hasLogFiles = ({ files }: LoggerSettings): boolean => files.length > 0;

export const logFileTemplates = (settings: LoggerSettings): GeneratedFile[] =>
	when(hasLogFiles(settings), logRoutesTemplate(settings), {
		...logFilesTemplate,
		content:
			settings.library === "native"
				? logFilesTemplate.content
						.replace(/\n\nexport const logFilesStream[\s\S]*$/, "")
						.replace('import { Writable } from "node:stream";\n', "")
				: logFilesTemplate.content
	});
