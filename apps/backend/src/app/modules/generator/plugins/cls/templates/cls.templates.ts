import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const CONTEXT_DIR = "src/modules/context";
export const CONTEXT_IMPORT_PATH = "@/modules/context/request-context";

export interface ContextSettings {
	/** Writes a line when each request ends */
	requestLog: boolean;
	/** The logger is there: each run of a job says how it ended */
	jobLog: boolean;
	/** Something in the project runs jobs */
	jobs: boolean;
	authentication: boolean;
}

const runAsJob = (jobLog: boolean) =>
	jobLog
		? `
const logger = new Logger(LogContext.Jobs);

/** Runs a job in a context of its own: every line it logs has its name and the same id, and the last says how it went */
export function runAsJob<T>(name: string, run: () => Promise<T> | T): Promise<T> {
  const context = requestContext();
  return context.run({ ifNested: "override" }, async () => {
    context.set(CLS_ID, randomUUID());
    context.set("job", name);
    const startedAt = performance.now();
    const duration = () => Math.round(performance.now() - startedAt);
    try {
      const result = await run();
      logger.log({ message: \`\${name} finished\`, duration: duration() });
      return result;
    } catch (error) {
      logger.error({ message: \`\${name} failed\`, duration: duration() }, error);
      throw error;
    }
  });
}
`
		: `
/** Runs a job in a context of its own, with an id like the one of a request */
export function runAsJob<T>(name: string, run: () => Promise<T> | T): Promise<T> {
  const context = requestContext();
  return context.run({ ifNested: "override" }, async () => {
    context.set(CLS_ID, randomUUID());
    context.set("job", name);
    return run();
  });
}
`;

const contextTemplate = ({ jobs, jobLog, authentication }: ContextSettings): GeneratedFile => ({
	name: "request-context.ts",
	path: CONTEXT_DIR,
	content: `
${[
	...when(jobs, 'import { randomUUID } from "node:crypto";'),
	...when(jobs && jobLog, 'import { Logger } from "@nestjs/common";'),
	`import { ${jobs ? "CLS_ID, " : ""}type ClsService, ClsServiceManager, type ClsStore } from "nestjs-cls";`,
	...when(jobs && jobLog, 'import { LogContext } from "@/modules/logger/logger.constants";')
].join("\n")}

/** What is known about the request${jobs ? " or job" : ""} being served. Add your own fields, such as a tenant */
export interface RequestContext extends ClsStore {
  userId?: string;${jobs ? "\n  /** Name of the job, outside a request */\n  job?: string;" : ""}
  /** Body of the request, when the logger records it */
  body?: unknown;
}

/** For code outside the dependency injection; in a provider, inject \`ClsService<RequestContext>\` */
export const requestContext = (): ClsService<RequestContext> => ClsServiceManager.getClsService<RequestContext>();
${
	authentication
		? `
/** Called when the session or token of a request is accepted */
export function identifyUser(userId: string | undefined): void {
  const context = requestContext();
  if (userId && context.isActive()) context.set("userId", userId);
}
`
		: ""
}${jobs ? runAsJob(jobLog) : ""}`.trim()
});

const moduleTemplate = ({ requestLog }: ContextSettings): GeneratedFile => ({
	name: "context.module.ts",
	path: CONTEXT_DIR,
	content: `
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Module } from "@nestjs/common";
import { ClsModule } from "nestjs-cls";
${requestLog ? 'import { logWhenDone } from "@/modules/logger/request-log";\n' : ""}
const REQUEST_ID_HEADER = "x-request-id";

/** The id a proxy or another service already gave the request, so one id follows it everywhere */
function requestId({ headers }: IncomingMessage): string {
  const given = headers[REQUEST_ID_HEADER];
  return typeof given === "string" && /^[\\w.-]{1,64}$/.test(given) ? given : randomUUID();
}

/** Opens the context of every request, and answers its id in the X-Request-Id header */
@Module({
  imports: [
    ClsModule.forRoot({
      global: true,
      middleware: {
        mount: true,
        generateId: true,
        idGenerator: requestId,
        setup: (cls, ${requestLog ? "request" : "_request"}: IncomingMessage, response: ServerResponse) => {
          response.setHeader(REQUEST_ID_HEADER, cls.getId());${requestLog ? "\n          logWhenDone(request, response);" : ""}
        }
      }
    })
  ]
})
export class ContextModule {}
`.trim()
});

export const contextFiles = (settings: ContextSettings): GeneratedFile[] => [
	contextTemplate(settings),
	moduleTemplate(settings)
];

export const CONTEXT_USAGE: UsageNote = {
	title: "Request context (CLS)",
	text: "Every request has an id, answered in the `X-Request-Id` header, and a context any provider reads without receiving the request. Add your own fields to `RequestContext`.",
	code: `
import { Injectable } from "@nestjs/common";
import { ClsService } from "nestjs-cls";
import type { RequestContext } from "${CONTEXT_IMPORT_PATH}";

@Injectable()
export class AuditService {
  public constructor(private readonly context: ClsService<RequestContext>) {}

  public describe(action: string): string {
    return \`\${this.context.get("userId") ?? "anonymous"} \${action} (\${this.context.getId()})\`;
  }
}`
};
