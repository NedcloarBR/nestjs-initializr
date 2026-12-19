import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { logsRequests } from "../logger/templates/index.js";
import { runsJobs } from "../schedule/generated-jobs.js";
import { CONTEXT_DIR, CONTEXT_USAGE, contextFiles } from "./templates/index.js";

/**
 * CLS Plugin - the context of each request with nestjs-cls: its id, the signed-in user and what the project adds
 *
 * Every logger turns it on, as that is where the lines get their ids from
 */
@Plugin({
	name: "cls",
	displayName: "Request Context",
	description: "Request id, user and your own data anywhere in the code with nestjs-cls",
	// Before the databases: the transactions of TypeORM use the context this module opens
	priority: 840
})
export class ClsPlugin extends BasePlugin {
	shouldActivate({ metadata }: GeneratorContext): boolean {
		return (metadata.modules?.includes("cls") ?? false) || Boolean(metadata.logger);
	}

	protected onGenerate(): void {
		this.addPkg("nestjs-cls");
		const { metadata } = this.ctx;
		const files = contextFiles({
			requestLog: logsRequests(metadata),
			jobLog: Boolean(this.loggerLibrary),
			jobs: runsJobs(metadata),
			authentication: this.hasModule("authentication")
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);
		this.addUsage(CONTEXT_USAGE);
		this.setConstants({ import: "ContextModule", from: `${CONTEXT_DIR}/context.module` });
	}
}
