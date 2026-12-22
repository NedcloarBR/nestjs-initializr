import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { ENV, SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import { COMPOSE_HARDENING, COMPOSE_LOGGING, type ComposeService } from "../../../core/docker-contributions.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const TELEMETRY_DIR = "src/modules/telemetry";

export const TELEMETRY_SIGNALS = ["traces", "metrics", "logs"] as const;
export type TelemetrySignal = (typeof TELEMETRY_SIGNALS)[number];

export interface OpenTelemetrySettings {
	fastify: boolean;
	express: boolean;
	health: boolean;
	/** ES modules, which every NestJS 12 package is, are only patched through a loader hook */
	loaderHook: boolean;
}

export const otlpEndpoint = (host: string) => `http://${host}:${SERVICE_PORTS.otlp}`;

/** The SDK reads these by itself */
export const signalsEnv = (selected: readonly TelemetrySignal[]) =>
	TELEMETRY_SIGNALS.map(
		(signal) => `OTEL_${signal.toUpperCase()}_EXPORTER=${selected.includes(signal) ? "otlp" : "none"}`
	);

/** Grafana with its databases and an OpenTelemetry collector, for development; keeps nothing between restarts */
export const grafanaService: ComposeService = {
	name: "grafana",
	definition: `
    image: grafana/otel-lgtm:0.44.0
    restart: unless-stopped
    user: "1000:0"
    read_only: true
${COMPOSE_HARDENING}
    environment:
      GF_SECURITY_ADMIN_PASSWORD: \${${ENV.grafanaPassword}}
      GF_AUTH_ANONYMOUS_ENABLED: "false"
    ports:
      - "127.0.0.1:\${GRAFANA_PORT:-${SERVICE_PORTS.grafana}}:3000"
      - "127.0.0.1:\${OTLP_PORT:-${SERVICE_PORTS.otlp}}:${SERVICE_PORTS.otlp}"
    tmpfs:
      - /tmp
      - /data:mode=1777
      - /var/tempo:mode=1777
    healthcheck:
      test: ["CMD", "/otel-lgtm/docker/healthcheck.sh"]
      interval: 10s
      timeout: 5s
      start_period: 60s
      retries: 5
    mem_limit: 2g
    pids_limit: 600
${COMPOSE_LOGGING}`
};

export function openTelemetryInstrumentation({ fastify, express, health, loaderHook }: OpenTelemetrySettings): string {
	const imports = [
		...when(loaderHook, 'import { register } from "node:module";', 'import { pathToFileURL } from "node:url";'),
		...when(fastify, 'import { FastifyOtelInstrumentation } from "@fastify/otel";'),
		'import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";',
		'import { NodeSDK } from "@opentelemetry/sdk-node";'
	];
	const settings = [
		`// Sockets, lookups and middleware: many spans that say little about a request
        "@opentelemetry/instrumentation-dns": { enabled: false }`,
		'"@opentelemetry/instrumentation-net": { enabled: false }',
		'"@opentelemetry/instrumentation-router": { enabled: false }',
		...when(
			express,
			`"@opentelemetry/instrumentation-express": {
          ignoreLayersType: [ExpressLayerType.MIDDLEWARE, ExpressLayerType.REQUEST_HANDLER]
        }`
		),
		...when(
			health,
			`// Probes every few seconds would bury the other requests
        "@opentelemetry/instrumentation-http": {
          ignoreIncomingRequestHook: (request) => request.url?.endsWith("/health") ?? false
        }`
		)
	];
	const instrumentations = [
		`getNodeAutoInstrumentations({
        ${settings.join(",\n        ")}
      })`,
		...when(fastify, "new FastifyOtelInstrumentation({ registerOnInitialization: true, instrumentHooks: false })")
	];
	if (express) imports.splice(-1, 0, 'import { ExpressLayerType } from "@opentelemetry/instrumentation-express";');

	return `
${imports.join("\n")}

function createSdk(): NodeSDK {
${loaderHook ? '  // ES modules, which every NestJS package is, can only be patched through this hook\n  register("@opentelemetry/instrumentation/hook.mjs", pathToFileURL(__filename));\n' : ""}  return new NodeSDK({
    instrumentations: [
      ${instrumentations.join(",\n      ")}
    ]
  });
}

/** Undefined without a collector to send to. The other OTEL_* variables are read by the SDK */
export const telemetry = process.env.${ENV.otlpEndpoint} ? createSdk() : undefined;
telemetry?.start();
`;
}

export const openTelemetryFiles: GeneratedFile[] = [
	{
		name: "with-span.ts",
		path: TELEMETRY_DIR,
		content: `
import { type Attributes, type Span, SpanStatusCode, trace } from "@opentelemetry/api";

const tracer = trace.getTracer("app");

/**
 * Runs the function inside a span: what it calls (queries, requests) is nested in it, and an error marks it as failed.
 * Use it for the steps of your own code; requests, queries and controllers already have theirs
 */
export function withSpan<T>(name: string, attributes: Attributes, run: (span: Span) => Promise<T> | T): Promise<T> {
  return tracer.startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await run(span);
    } catch (error) {
      span.recordException(error instanceof Error ? error : String(error));
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
`.trim()
	},
	{
		name: "telemetry.module.ts",
		path: TELEMETRY_DIR,
		content: `
import { Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { telemetry } from "@/instrumentation/opentelemetry";

/** The SDK starts in src/instrumentation, before NestJS; here it sends what is left when the application stops */
@Module({})
export class TelemetryModule implements OnApplicationShutdown {
  private readonly logger = new Logger(TelemetryModule.name);

  public async onApplicationShutdown(): Promise<void> {
    try {
      await telemetry?.shutdown();
    } catch (error) {
      this.logger.warn(\`The last traces were not sent: \${String(error)}\`);
    }
  }
}
`.trim()
	}
];

export const OPENTELEMETRY_USAGE: UsageNote = {
	title: "OpenTelemetry",
	text: "Requests, queries and jobs already have their spans. Add one around a step of your own code with `withSpan()`.",
	code: `
import { Injectable } from "@nestjs/common";
import { withSpan } from "@/modules/telemetry/with-span";

@Injectable()
export class ImportsService {
  public run(file: string): Promise<number> {
    return withSpan("import-file", { file }, async () => 0);
  }
}`
};
