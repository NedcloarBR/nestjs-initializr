import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	RESILIENCE_DIR,
	RESILIENCE_EXTENSIONS,
	RESILIENCE_USAGE,
	type ResilienceExtension,
	resilienceFiles
} from "./templates/index.js";

/**
 * Resilience Plugin - @nestjs/resilience: retries, timeouts, circuit breakers, bulkheads and fallbacks as decorators
 *
 * One preset per dependency
 */
@Plugin({
	name: "resilience",
	displayName: "Resilience",
	description: "Retries, timeouts, circuit breakers, bulkheads and fallbacks with @nestjs/resilience",
	// After idempotency: the global interceptor of the module imported first runs outermost
	priority: 370,
	nestVersions: ["12"],
	options: {
		extensions: { multiple: true, optional: true, values: RESILIENCE_EXTENSIONS, default: ["logger"] }
	}
})
export class ResiliencePlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("resilience") ?? false;
	}

	protected onGenerate(): void {
		const extensions = this.getOption<ResilienceExtension[]>("extensions");

		this.addPkg("@nestjs/resilience");

		const files = resilienceFiles(extensions.includes("logger"));
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addUsage(RESILIENCE_USAGE);
		this.setConstants([{ import: "AppResilienceModule", from: `${RESILIENCE_DIR}/resilience.module` }]);
	}
}
