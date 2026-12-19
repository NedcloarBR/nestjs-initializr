import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { ENV } from "../../../../constants/generated-services.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import {
	grafanaService,
	OPENTELEMETRY_USAGE,
	openTelemetryFiles,
	openTelemetryInstrumentation,
	otlpEndpoint,
	signalsEnv,
	TELEMETRY_DIR,
	TELEMETRY_SIGNALS,
	type TelemetrySignal
} from "./templates/index.js";

/**
 * OpenTelemetry Plugin - traces, metrics and logs over OTLP
 *
 * With Docker a container has Grafana and its databases; without an endpoint nothing is recorded
 */
@Plugin({
	name: "opentelemetry",
	displayName: "OpenTelemetry",
	description: "Traces, metrics and logs with OpenTelemetry, seen in Grafana",
	// Imported before the modules that use it: global modules shut down in reverse order, so their last spans are sent
	priority: 870,
	// The OpenTelemetry SDK dropped Node.js 20
	nodeVersions: ["22", "24"],
	options: {
		signals: {
			multiple: true,
			values: TELEMETRY_SIGNALS,
			default: ["traces", "metrics"],
			// The logger of NestJS writes straight to the terminal, where OpenTelemetry cannot read
			requires: { logs: { loggers: ["pino", "winston"] } }
		}
	}
})
export class OpenTelemetryPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("opentelemetry") ?? false;
	}

	protected onGenerate(): void {
		const settings = {
			fastify: this.isFastify,
			express: this.isExpress,
			health: this.hasModule("health"),
			loaderHook: this.isEsm || this.nestVersion === "12"
		};

		this.addPkg("@opentelemetry/api");
		this.addPkg("@opentelemetry/auto-instrumentations-node");
		this.addPkg("@opentelemetry/sdk-node");
		if (settings.loaderHook) this.addPkg("@opentelemetry/instrumentation");
		// The instrumentation of winston sends the logs with it
		if (this.loggerLibrary === "winston" && this.getOption<TelemetrySignal[]>("signals").includes("logs")) {
			this.addPkg("@opentelemetry/winston-transport");
		}
		if (settings.fastify) this.addPkg("@fastify/otel");
		if (settings.express) this.addPkg("@opentelemetry/instrumentation-express");

		this.setupEnv();
		this.addInstrumentation({ name: "opentelemetry", content: openTelemetryInstrumentation(settings) });
		for (const file of openTelemetryFiles) this.createFile(file.name, file.path, file.content);

		this.addUsage(OPENTELEMETRY_USAGE);
		this.setConstants([{ import: "TelemetryModule", from: `${TELEMETRY_DIR}/telemetry.module` }]);
	}

	private setupEnv(): void {
		const withDocker = this.ctx.metadata.docker ?? false;
		this.appendEnv(
			[
				`OTEL_SERVICE_NAME=${this.projectName}`,
				`${ENV.otlpEndpoint}=${withDocker ? otlpEndpoint("localhost") : ""}`,
				...signalsEnv(this.getOption<TelemetrySignal[]>("signals"))
			],
			withDocker
				? "OpenTelemetry. Grafana runs at http://localhost:3002 (user admin, password below)"
				: "OpenTelemetry: address of a collector, like http://localhost:4318. Nothing is recorded without it"
		);
		if (!withDocker) return;
		this.appendEnv([`${ENV.grafanaPassword}=${randomSecret("grafana")}`]);
		this.addDocker({
			environment: [`${ENV.otlpEndpoint}=${otlpEndpoint(grafanaService.name)}`],
			service: grafanaService
		});
	}
}
