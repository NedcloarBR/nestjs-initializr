import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import { LOGGER_DIR, type LoggerSettings } from "./logger-settings.js";

export const viewerEnvironment = (password: string) => ["LOG_VIEWER_USERNAME=admin", `LOG_VIEWER_PASSWORD=${password}`];

const readerTemplate: GeneratedFile = {
	name: "log-reader.ts",
	path: LOGGER_DIR,
	content: `
import { type FileHandle, open } from "node:fs/promises";
import { Injectable } from "@nestjs/common";
import { listLogFiles, type LogFileInfo } from "./log-files";
import type { LogRecord } from "./log-record";
import { LOG_ROUTES } from "./log-routes";
import { LOG_LEVELS, type LogLevel } from "./logger.constants";

const PAGE_SIZE = 100;
const CHUNK_BYTES = 64 * 1024;
/** Per page: a search that finds little stops here, and goes on from there in the next page */
const MAX_BYTES_READ = 32 * 1024 * 1024;

export interface LogSearch {
  route: string;
  /** This level and the more serious ones */
  level?: LogLevel;
  /** Any text of the line: part of a message, the id of a request or of a user */
  text?: string;
  /** Where the previous page stopped */
  cursor?: string;
}

export interface LogPage {
  records: LogRecord[];
  next?: string;
}

/** Lines of a file from the last to the first, each with the position where it starts */
async function* readBackwards(file: FileHandle, end: number): AsyncGenerator<{ line: string; start: number }> {
  let position = end;
  let rest = Buffer.alloc(0);
  while (position > 0) {
    const size = Math.min(CHUNK_BYTES, position);
    position -= size;
    const { buffer } = await file.read(Buffer.alloc(size), 0, size, position);
    let data = Buffer.concat([buffer, rest]);
    let lineBreak = data.lastIndexOf(10);
    while (lineBreak !== -1) {
      const line = data.subarray(lineBreak + 1);
      if (line.length > 0) yield { line: line.toString(), start: position + lineBreak + 1 };
      data = data.subarray(0, lineBreak);
      lineBreak = data.lastIndexOf(10);
    }
    rest = data;
  }
  if (rest.length > 0) yield { line: rest.toString(), start: 0 };
}

function parse(line: string): LogRecord | undefined {
  try {
    return JSON.parse(line) as LogRecord;
  } catch {
    // Half of a line, as after a crash
    return undefined;
  }
}

/** What a search already found, and how much of the files it read */
class PageCollector {
  public readonly records: LogRecord[] = [];
  private bytes = 0;
  private readonly levels: readonly LogLevel[];
  private readonly text?: string;

  public constructor({ level = "verbose", text }: LogSearch) {
    this.levels = LOG_LEVELS.slice(0, LOG_LEVELS.indexOf(level) + 1);
    this.text = text?.toLowerCase();
  }

  /** Whether the page is complete after this line */
  public add(line: string): boolean {
    this.bytes += line.length;
    const record = !this.text || line.toLowerCase().includes(this.text) ? parse(line) : undefined;
    if (record && this.levels.includes(record.level)) this.records.push(record);
    return this.records.length === PAGE_SIZE || this.bytes > MAX_BYTES_READ;
  }
}

/** Reads the files from the end, so the latest lines come first and a big file costs the same as a small one */
@Injectable()
export class LogReader {
  public readonly routes = LOG_ROUTES.map(({ name }) => name);

  public async search(search: LogSearch): Promise<LogPage> {
    const route = LOG_ROUTES.find(({ name }) => name === search.route);
    const files = route ? listLogFiles(route) : [];
    // The cursor comes from the address bar: it only chooses among the files of this list
    const [cursorFile, position] = search.cursor?.split(":") ?? [];
    const first = files.findIndex((file) => file.name === cursorFile);
    const page = new PageCollector(search);

    for (const file of files.slice(Math.max(first, 0))) {
      const end = file.name === cursorFile ? Number(position) || 0 : undefined;
      const stoppedAt = await this.readFile(file, page, end);
      if (stoppedAt !== undefined) return { records: page.records, next: \`\${file.name}:\${stoppedAt}\` };
    }
    return { records: page.records };
  }

  /** Where it stopped, when the page got complete */
  private async readFile({ path }: LogFileInfo, page: PageCollector, end?: number): Promise<number | undefined> {
    const file = await open(path);
    try {
      const { size } = await file.stat();
      for await (const { line, start } of readBackwards(file, Math.min(end ?? size, size))) {
        if (page.add(line)) return start;
      }
      return undefined;
    } finally {
      await file.close();
    }
  }
}
`.trim()
};

const guardTemplate: GeneratedFile = {
	name: "log-viewer.guard.ts",
	path: LOGGER_DIR,
	content: `
import { createHash, timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

const digest = (value: string) => createHash("sha256").update(value).digest();
const matches = (given: string, expected: string) => timingSafeEqual(digest(given), digest(expected));

/** Basic auth, which browsers ask for by themselves. Without LOG_VIEWER_PASSWORD the page stays closed */
@Injectable()
export class LogViewerGuard implements CanActivate {
  public constructor(private readonly adapterHost: HttpAdapterHost) {}

  public canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const { authorization = "" } = http.getRequest<{ headers: { authorization?: string } }>().headers;
    const { LOG_VIEWER_USERNAME: username = "admin", LOG_VIEWER_PASSWORD: password } = process.env;
    const [scheme, encoded = ""] = authorization.split(" ");
    const given = Buffer.from(encoded, "base64").toString();
    if (password && scheme === "Basic" && matches(given, \`\${username}:\${password}\`)) return true;

    this.adapterHost.httpAdapter.setHeader(http.getResponse(), "WWW-Authenticate", 'Basic realm="logs"');
    throw new UnauthorizedException();
  }
}
`.trim()
};

const pageTemplate: GeneratedFile = {
	name: "log-viewer.page.ts",
	path: LOGGER_DIR,
	content: `
import type { LogPage, LogSearch } from "./log-reader";
import type { LogRecord } from "./log-record";
import { LOG_LEVELS } from "./logger.constants";

const REFRESH_SECONDS = 5;

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Every value of the page goes through here: lines carry what visitors sent */
const escapeHtml = (value = ""): string => value.replace(/[&<>"']/g, (char) => ENTITIES[char]);

const STYLE = \`
  :root { color-scheme: light dark; font: 14px/1.5 system-ui, sans-serif; }
  body { margin: 0; padding: 1rem; }
  form { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; position: sticky; top: 0; padding: .5rem 0; background: Canvas; }
  input, select, button { font: inherit; padding: .35rem .5rem; }
  input[type=search] { flex: 1; min-width: 12rem; }
  details { border-top: 1px solid color-mix(in srgb, CanvasText 15%, transparent); }
  summary { display: flex; flex-wrap: wrap; gap: .25rem .75rem; padding: .35rem 0; cursor: pointer; font-family: ui-monospace, monospace; font-size: 13px; }
  summary time, summary i { opacity: .7; font-style: normal; }
  summary b { min-width: 4.5rem; }
  summary span { flex: 1; min-width: 16rem; overflow-wrap: anywhere; }
  .fatal b, .error b { color: light-dark(#b91c1c, #f87171); }
  .warn b { color: light-dark(#b45309, #fbbf24); }
  pre { margin: 0 0 .75rem; padding: .75rem; overflow-x: auto; white-space: pre-wrap; overflow-wrap: anywhere; background: color-mix(in srgb, CanvasText 6%, transparent); }
  p { padding: 2rem 0; text-align: center; opacity: .8; }\`;

const options = (values: readonly string[], chosen?: string) =>
  values
    .map((value) => \`<option value="\${escapeHtml(value)}"\${value === chosen ? " selected" : ""}>\${escapeHtml(value)}</option>\`)
    .join("");

function link(search: LogSearch, changes: Partial<LogSearch>, text: string): string {
  const entries = Object.entries({ ...search, ...changes }).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return \`<a href="?\${escapeHtml(new URLSearchParams(entries).toString())}">\${escapeHtml(text)}</a>\`;
}

function row(record: LogRecord, search: LogSearch): string {
  const { time, level, context, message, requestId, error, ...fields } = record;
  const details = JSON.stringify({ ...fields, requestId }, null, 2);
  return \`<details class="\${escapeHtml(level)}">
  <summary><time>\${escapeHtml(time.replace("T", " "))}</time><b>\${escapeHtml(level)}</b><i>\${escapeHtml(context)}</i><span>\${escapeHtml(message)}</span></summary>
  <pre>\${escapeHtml(details)}\${error ? \`\\n\\n\${escapeHtml(error.stack ?? error.message)}\` : ""}</pre>
  \${requestId ? link(search, { text: requestId, level: undefined, cursor: undefined }, "Everything from this request") : ""}
</details>\`;
}

/** A page without scripts, so the strictest security headers accept it */
export function renderLogs(routes: readonly string[], search: LogSearch, page: LogPage, refresh: boolean): string {
  const rows = page.records.map((record) => row(record, search)).join("\\n");
  return \`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
\${refresh ? \`<meta http-equiv="refresh" content="\${REFRESH_SECONDS}">\` : ""}
<title>Logs</title>
<style>\${STYLE}</style>
</head>
<body>
<form method="get">
  <select name="route" aria-label="File">\${options(routes, search.route)}</select>
  <select name="level" aria-label="Lowest level">\${options(LOG_LEVELS, search.level ?? "verbose")}</select>
  <input type="search" name="text" value="\${escapeHtml(search.text)}" placeholder="Message, request id, user..." aria-label="Search">
  <label><input type="checkbox" name="refresh" value="on"\${refresh ? " checked" : ""}> Refresh every \${REFRESH_SECONDS} s</label>
  <button>Search</button>
</form>
<main>
\${rows || "<p>No lines here.</p>"}
\${page.next ? \`<p>\${link(search, { cursor: page.next }, "Older lines")}</p>\` : ""}
</main>
</body>
</html>\`;
}
`.trim()
};

const controllerTemplate = (swagger: boolean): GeneratedFile => ({
	name: "log-viewer.controller.ts",
	path: LOGGER_DIR,
	content: `
import { Controller, Get, Header, Query, UseGuards } from "@nestjs/common";
${swagger ? 'import { ApiExcludeController } from "@nestjs/swagger";\n' : ""}import { LogReader, type LogSearch } from "./log-reader";
import { LogViewerGuard } from "./log-viewer.guard";
import { renderLogs } from "./log-viewer.page";
import { LOG_LEVELS } from "./logger.constants";

/** A repeated parameter arrives as a list */
const text = (value: unknown): string | undefined => (typeof value === "string" && value ? value : undefined);

/** Reads the log files in the browser */
${swagger ? "@ApiExcludeController()\n" : ""}@Controller("logs")
@UseGuards(LogViewerGuard)
export class LogViewerController {
  public constructor(private readonly reader: LogReader) {}

  @Get()
  @Header("Content-Type", "text/html; charset=utf-8")
  @Header("Cache-Control", "no-store")
  public async show(@Query() query: Record<string, unknown>): Promise<string> {
    const search: LogSearch = {
      route: text(query.route) ?? this.reader.routes[0],
      level: LOG_LEVELS.find((level) => level === query.level),
      text: text(query.text),
      cursor: text(query.cursor)
    };
    return renderLogs(this.reader.routes, search, await this.reader.search(search), query.refresh === "on");
  }
}
`.trim()
});

export const viewerFiles = ({ viewer, swagger }: LoggerSettings): GeneratedFile[] =>
	when(viewer, readerTemplate, guardTemplate, pageTemplate, controllerTemplate(swagger));
