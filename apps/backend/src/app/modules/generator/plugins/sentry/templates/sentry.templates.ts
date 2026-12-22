import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";

export const SENTRY_DIR = "src/modules/sentry";

export const SENTRY_EXTENSIONS = ["profiling"] as const;
export type SentryExtension = (typeof SENTRY_EXTENSIONS)[number];

export interface SentrySettings {
	extensions: readonly SentryExtension[];
	health: boolean;
	/** OpenTelemetry records the traces, and Sentry attaches its errors to them */
	openTelemetry: boolean;
	fastify: boolean;
}

export function sentryInstrumentation({ extensions, health, openTelemetry, fastify }: SentrySettings): string {
	const profiling = extensions.includes("profiling");
	const integrations = [
		...when(openTelemetry, "Sentry.openTelemetryIntegration()"),
		...when(profiling, "nodeProfilingIntegration()")
	];
	const options = [
		"// Without a DSN the SDK stays silent",
		"dsn: process.env.SENTRY_DSN,",
		'environment: process.env.NODE_ENV ?? "development",',
		openTelemetry
			? "// No tracesSampleRate: OpenTelemetry records the traces, and the errors point at them"
			: "tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),",
		...when(
			health && !openTelemetry,
			"// Probes every few seconds say nothing about the users, and count towards the plan",
			'ignoreSpans: [{ name: /\\/health$/, attributes: { "sentry.op": "http.server" } }],'
		),
		...when(
			openTelemetry && fastify,
			"// Both would register the same plugin in Fastify, which refuses to start",
			`integrations: (defaults) => [...defaults.filter(({ name }) => name !== "Fastify"), ${integrations.join(", ")}],`
		),
		...when(integrations.length > 0 && !(openTelemetry && fastify), `integrations: [${integrations.join(", ")}],`),
		...when(profiling, "profileSessionSampleRate: 1,", `profileLifecycle: ${openTelemetry ? '"manual"' : '"trace"'},`),
		"// The SDK sends all of this by default. Turn on only what your privacy policy covers",
		`dataCollection: {
    userInfo: false,
    cookies: false,
    httpBodies: [],
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
    graphQL: { document: true, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false }
  }`
	];

	return `
import * as Sentry from "@sentry/nestjs";
${profiling ? 'import { nodeProfilingIntegration } from "@sentry/profiling-node";\n' : ""}
Sentry.init({
  ${options.join("\n  ")}
});
${profiling && openTelemetry ? "\n// Profiles usually follow the traces of Sentry; here they run from start to finish\nif (process.env.SENTRY_DSN) Sentry.profiler.startProfiler();\n" : ""}`;
}

const moduleTemplate: GeneratedFile = {
	name: "sentry.module.ts",
	path: SENTRY_DIR,
	content: `
import { Module, type OnApplicationShutdown } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import * as Sentry from "@sentry/nestjs";
import { SentryGlobalFilter, SentryModule } from "@sentry/nestjs/setup";

const FLUSH_TIMEOUT = 2_000;

/**
 * Reports every error that is not an HttpException (a 404 or a failed validation is not a bug).
 * The options are in src/instrumentation/sentry.ts, which runs before NestJS
 */
@Module({
  imports: [SentryModule.forRoot()],
  // Keep it before your own filters: the last one registered is asked first
  providers: [{ provide: APP_FILTER, useClass: SentryGlobalFilter }]
})
export class AppSentryModule implements OnApplicationShutdown {
  public async onApplicationShutdown(): Promise<void> {
    await Sentry.flush(FLUSH_TIMEOUT);
  }
}
`.trim()
};

export function sentryFiles(): GeneratedFile[] {
	return [moduleTemplate];
}
