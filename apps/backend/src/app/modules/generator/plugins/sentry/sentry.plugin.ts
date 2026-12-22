import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	SENTRY_DIR,
	SENTRY_EXTENSIONS,
	type SentryExtension,
	sentryFiles,
	sentryInstrumentation
} from "./templates/index.js";

/**
 * Sentry Plugin - @sentry/nestjs: errors, traces and, optionally, CPU profiles
 *
 * Sends nothing until the project has a DSN. With OpenTelemetry the traces are left to it
 */
@Plugin({
	name: "sentry",
	displayName: "Sentry",
	description: "Error tracking and performance monitoring with @sentry/nestjs",
	// Right after config: global modules shut down in reverse order, so errors of the shutdown are still sent
	priority: 860,
	options: {
		extensions: { multiple: true, optional: true, values: SENTRY_EXTENSIONS, default: [] }
	}
})
export class SentryPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("sentry") ?? false;
	}

	protected onGenerate(): void {
		const extensions = this.getOption<SentryExtension[]>("extensions");
		const settings = {
			extensions,
			health: this.hasModule("health"),
			fastify: this.isFastify,
			openTelemetry: this.hasModule("opentelemetry")
		};

		this.addPkg("@sentry/nestjs");
		if (extensions.includes("profiling")) this.addPkg("@sentry/profiling-node");

		this.appendEnv(["SENTRY_DSN="], "From Project Settings > Client Keys (DSN) in Sentry. Nothing is sent without it");
		if (!settings.openTelemetry) {
			this.appendEnv(
				["SENTRY_TRACES_SAMPLE_RATE=1"],
				"Share of the requests traced, from 0 to 1; lower it in production"
			);
		}

		this.addInstrumentation({ name: "sentry", content: sentryInstrumentation(settings) });
		for (const file of sentryFiles()) this.createFile(file.name, file.path, file.content);

		this.setConstants([{ import: "AppSentryModule", from: `${SENTRY_DIR}/sentry.module` }]);
	}
}
