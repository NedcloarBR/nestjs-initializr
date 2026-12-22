import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { SqlDatabase } from "../../database/databases.js";
import { type StoreKitPackage, storeKitMigration, storeKitProvider } from "../../typeorm/templates/index.js";

export const WORKFLOWS_DIR = "src/modules/workflows";

/** The database of the application, shared by every instance, or one process's memory */
export const WORKFLOW_STORES = ["typeorm", "memory"] as const;
export type WorkflowStoreName = (typeof WORKFLOW_STORES)[number];

/** Databases the package ships a store for; it refuses MariaDB at startup */
export const WORKFLOW_DATABASES: SqlDatabase[] = ["postgres", "mysql"];

export const WORKFLOW_EXTENSIONS = ["retention"] as const;
export type WorkflowExtension = (typeof WORKFLOW_EXTENSIONS)[number];

export interface WorkflowsSettings {
	store: WorkflowStoreName;
	/** Set with the TypeORM store */
	database: SqlDatabase | undefined;
	retention: boolean;
}

const WORKFLOWS_KIT: StoreKitPackage = {
	name: "@nestjs/workflows",
	storage: "WorkflowStorage",
	postgresStore: "PostgresWorkflowStore",
	mysqlStore: "MySqlWorkflowStore"
};

const constantsTemplate = (retention: boolean): GeneratedFile => ({
	name: "workflows.constants.ts",
	path: WORKFLOWS_DIR,
	content: [
		`/** Instances each process executes at once; parked ones (sleeping, waiting) don't count */
export const WORKFLOW_CONCURRENCY = 10;
/** How long a crashed process keeps its instances before another takes them over */
export const WORKFLOW_LEASE = "30s";
/** How long a shutdown waits for the steps that are running */
export const WORKFLOW_SHUTDOWN_TIMEOUT = "10s";`,
		...when(
			retention,
			`/** Every night, in UTC */
export const WORKFLOW_RETENTION_CRON = "30 3 * * *";
/** Keep it longer than the time your webhooks' senders retry for: a signal's id is only known while it is stored */
export const WORKFLOW_RETENTION = "30d";`
		)
	].join("\n\n")
});

const retentionTemplate: GeneratedFile = {
	name: "retention.workflow.ts",
	path: WORKFLOWS_DIR,
	content: `
import { Workflow, WorkflowClient, type WorkflowContext, type WorkflowRunner } from "@nestjs/workflows";
import { WORKFLOW_RETENTION, WORKFLOW_RETENTION_CRON } from "./workflows.constants";

/**
 * Deletes the instances that finished long ago, once per night however many processes run. Those whose compensation
 * failed stay: they wait for a person
 */
@Workflow("workflow-retention", {
  schedules: [{ id: "workflow-retention", cron: WORKFLOW_RETENTION_CRON, missed: "once" }]
})
export class RetentionWorkflow implements WorkflowRunner<null> {
  public constructor(private readonly workflowClient: WorkflowClient) {}

  public async run(context: WorkflowContext): Promise<void> {
    await context.step("purge", () => this.workflowClient.purge({ olderThan: WORKFLOW_RETENTION }));
  }
}
`.trim()
};

function moduleTemplate({ store, database, retention }: WorkflowsSettings): GeneratedFile {
	const typeorm = store === "typeorm";
	const kit = storeKitProvider(WORKFLOWS_KIT, database);
	const providers = [...when(typeorm, kit.provider), ...when(retention, "RetentionWorkflow")];
	const imports = [
		'import { Module } from "@nestjs/common";',
		`import { WorkflowsModule${typeorm ? ", WorkflowStorage" : ""} } from "@nestjs/workflows";`,
		...when(typeorm, ...kit.imports),
		...when(retention, 'import { RetentionWorkflow } from "./retention.workflow";'),
		'import { WORKFLOW_CONCURRENCY, WORKFLOW_LEASE, WORKFLOW_SHUTDOWN_TIMEOUT } from "./workflows.constants";'
	];
	const options = [
		`worker: {
        concurrency: WORKFLOW_CONCURRENCY,
        leaseDuration: WORKFLOW_LEASE,
        shutdownTimeout: WORKFLOW_SHUTDOWN_TIMEOUT
      }`,
		...when(
			!typeorm,
			"// Running instances are lost on restart: register a store on your database before running in production\n      allowInMemoryStorage: true"
		)
	];
	return {
		name: "workflows.module.ts",
		path: WORKFLOWS_DIR,
		content: `
${imports.join("\n")}

/**
 * Global: inject WorkflowClient anywhere to start, signal and cancel instances. Workflows are providers of the module
 * they belong to.${
		typeorm
			? " Pass the EntityManager of dataSource.transaction() as the transaction option of start() and signal()\n * to commit them with your rows"
			: ""
 }
 */
@Module({
  imports: [
    WorkflowsModule.forRoot({
      ${options.join(",\n      ")}
    })
  ]${providers.length > 0 ? `,\n  providers: [\n    ${providers.join(",\n    ")}\n  ]` : ""}
})
export class AppWorkflowsModule {}
`.trim()
	};
}

export function workflowsFiles(settings: WorkflowsSettings): GeneratedFile[] {
	const { store, database, retention } = settings;
	return [
		constantsTemplate(retention),
		moduleTemplate(settings),
		...when(retention, retentionTemplate),
		...when(
			store === "typeorm",
			storeKitMigration(WORKFLOWS_KIT, database, { name: "Workflows", timestamp: "1790000000005" })
		)
	];
}

export const WORKFLOWS_USAGE: UsageNote = {
	title: "Workflows",
	text: "Each `step()` runs once, even if the process restarts in the middle: the workflow goes on from where it stopped. List the class in the providers of its module.",
	code: `
import { Injectable } from "@nestjs/common";
import { Workflow, WorkflowClient, type WorkflowContext, type WorkflowRunner } from "@nestjs/workflows";

@Workflow("onboarding")
export class OnboardingWorkflow implements WorkflowRunner<{ userId: string }> {
  public async run(context: WorkflowContext, { userId }: { userId: string }): Promise<void> {
    await context.step("prepare", async () => {});
    await context.sleep("wait-a-day", "1d");
    await context.step("remind", async () => {});
  }
}

@Injectable()
export class OnboardingService {
  public constructor(private readonly workflows: WorkflowClient) {}

  public async start(userId: string): Promise<void> {
    await this.workflows.start(OnboardingWorkflow, { userId }, { id: \`onboarding-\${userId}\` });
  }
}`
};
