import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { BOOTSTRAP_ORDER } from "../../core/bootstrap-steps.js";
import {
	OBSERVE_DIR,
	OBSERVE_EXTENSIONS,
	type ObserveExtension,
	observeConfigNamespace,
	observeFiles
} from "./templates/index.js";

/**
 * Observe Plugin - @nestjs/observe: requests, jobs, queries and errors in the NestJS Observe dashboard
 *
 * Sends nothing until the project has its keys
 */
@Plugin({
	name: "observe",
	displayName: "NestJS Observe",
	description: "Monitoring of requests, jobs, queries and errors with @nestjs/observe",
	// Right after config: global modules shut down in reverse order, so the last jobs of the queues are still reported
	priority: 850,
	options: {
		extensions: { multiple: true, optional: true, values: OBSERVE_EXTENSIONS, default: [] }
	}
})
export class ObservePlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("observe") ?? false;
	}

	protected onGenerate(): void {
		const extensions = this.getOption<ObserveExtension[]>("extensions");

		this.addPkg("@nestjs/observe");
		this.appendEnv(
			["OBSERVE_APP_KEY=", "OBSERVE_APP_SECRET="],
			"Keys of observe.nestjs.com, from `npx @nestjs/observe link` or the API Keys page. Nothing is sent without them"
		);
		if (this.withConfig) this.addConfigNamespace(observeConfigNamespace);

		const files = observeFiles({
			projectName: this.projectName,
			extensions,
			authentication: this.hasModule("authentication"),
			health: this.hasModule("health"),
			openTelemetry: this.hasModule("opentelemetry"),
			withConfig: this.withConfig
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addBootstrapStep({
			order: BOOTSTRAP_ORDER.helpers,
			imports: [`import { ObserveInstrument } from "./${OBSERVE_DIR.replace("src/", "")}/observe.module";`],
			createOptions: ["instrument: ObserveInstrument"]
		});
		this.setConstants([{ import: "AppObserveModule", from: `${OBSERVE_DIR}/observe.module` }]);
	}
}
