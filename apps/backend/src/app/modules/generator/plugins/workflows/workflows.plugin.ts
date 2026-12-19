import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import type { SqlDatabase } from "../database/databases.js";
import { databaseState } from "../database/sql-orm-base.js";
import {
	WORKFLOW_DATABASES,
	WORKFLOW_EXTENSIONS,
	WORKFLOW_STORES,
	WORKFLOWS_DIR,
	WORKFLOWS_USAGE,
	type WorkflowExtension,
	type WorkflowStoreName,
	workflowsFiles
} from "./templates/index.js";

/**
 * Workflows Plugin - @nestjs/workflows: processes that take days as one method whose steps survive restarts
 *
 * Instances live in the TypeORM database through the package's own stores
 */
@Plugin({
	name: "workflows",
	displayName: "Durable Workflows",
	description: "Long-running processes with durable steps, timers, signals and compensation, with @nestjs/workflows",
	priority: 360,
	options: {
		workflowStore: {
			multiple: false,
			values: WORKFLOW_STORES,
			default: "memory",
			requires: { typeorm: { option: { module: "typeorm", name: "database", values: WORKFLOW_DATABASES } } }
		},
		extensions: { multiple: true, optional: true, values: WORKFLOW_EXTENSIONS, default: ["retention"] }
	}
})
export class WorkflowsPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("workflows") ?? false;
	}

	protected onGenerate(): void {
		const store = this.getOption<WorkflowStoreName>("workflowStore");
		const extensions = this.getOption<WorkflowExtension[]>("extensions");

		this.addPkg("@nestjs/workflows");

		const files = workflowsFiles({
			store,
			database: store === "typeorm" ? this.getState<SqlDatabase>(databaseState("typeorm")) : undefined,
			retention: extensions.includes("retention")
		});
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addUsage(WORKFLOWS_USAGE);
		this.setConstants([{ import: "AppWorkflowsModule", from: `${WORKFLOWS_DIR}/workflows.module` }]);
	}
}
