import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { EVENT_EMITTER_OPTIONS, EVENT_EMITTER_USAGE } from "./templates/index.js";

/**
 * Event Emitter Plugin - events inside the app with @nestjs/event-emitter
 */
@Plugin({
	name: "event-emitter",
	displayName: "Event Emitter",
	description: "Events inside the app with @nestjs/event-emitter",
	priority: 400
})
export class EventEmitterPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("event-emitter") ?? false;
	}

	protected onGenerate(): void {
		this.addPkg("@nestjs/event-emitter");
		this.addUsage(EVENT_EMITTER_USAGE);
		this.setConstants({
			import: "EventEmitterModule",
			package: "@nestjs/event-emitter",
			importArray: `EventEmitterModule.forRoot(${EVENT_EMITTER_OPTIONS})`
		});
	}
}
