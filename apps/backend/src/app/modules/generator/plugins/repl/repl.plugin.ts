import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { hasGeneratedJobs } from "../schedule/generated-jobs.js";
import { REPL_HISTORY, replTemplate, replUsage } from "./templates/index.js";

/** The NestJS REPL: the application without HTTP, to call its providers from a prompt, locally or in the container */
@Plugin({
	name: "repl",
	displayName: "REPL",
	description: "A prompt with the providers of the application, locally and inside the container",
	priority: 200
})
export class ReplPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("repl") ?? false;
	}

	protected onGenerate(): void {
		const template = replTemplate(this.hasModule("schedule") || hasGeneratedJobs(this.ctx.metadata));
		this.createFile(template.name, template.path, template.content);
		this.addScript("repl", "nest start --entryFile repl");
		this.appendToFile("", ".gitignore", `\n# Commands typed in the REPL\n${REPL_HISTORY.file}`);
		this.addDocker({ runtimeEnvironment: [`REPL_HISTORY=${REPL_HISTORY.container}`] });
		this.addUsage(replUsage(this.withDocker));
	}
}
