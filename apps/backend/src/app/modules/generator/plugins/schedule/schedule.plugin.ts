import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { hasGeneratedJobs } from "./generated-jobs.js";
import { SCHEDULED_JOB_IMPORT, scheduledJobTemplate } from "./templates/index.js";

/**
 * Schedule Plugin - Cron jobs, intervals and timeouts with @nestjs/schedule
 *
 * @ScheduledJob() joins the cron with the locks, Sentry and OpenTelemetry when the project has them. The modules that
 * come with jobs of their own turn it on
 */
@Plugin({
	name: "schedule",
	displayName: "Schedule",
	description: "Cron jobs, intervals and timeouts with @nestjs/schedule",
	priority: 400
})
export class SchedulePlugin extends BasePlugin {
	shouldActivate({ metadata }: GeneratorContext): boolean {
		return (metadata.modules?.includes("schedule") ?? false) || hasGeneratedJobs(metadata);
	}

	protected onGenerate(): void {
		const locks = this.hasModule("locks");
		this.addPkg("@nestjs/schedule");
		const decorator = scheduledJobTemplate({
			locks,
			sentry: this.hasModule("sentry"),
			openTelemetry: this.hasModule("opentelemetry"),
			context: this.hasRequestContext
		});
		this.createFile(decorator.name, decorator.path, decorator.content);
		this.addUsage({
			title: "Schedule",
			text: `Put \`@ScheduledJob()\` on a method of any provider.${
				locks ? " With several instances of the application, only one runs the job." : ""
			}`,
			code: `
import { Injectable } from "@nestjs/common";
import { CronExpression } from "@nestjs/schedule";
${SCHEDULED_JOB_IMPORT}

@Injectable()
export class CleanupJob {
  @ScheduledJob("cleanup", CronExpression.EVERY_DAY_AT_3AM)
  public async run(): Promise<void> {}
}`
		});
		this.setConstants({
			import: "ScheduleModule",
			package: "@nestjs/schedule",
			importArray: "ScheduleModule.forRoot()"
		});
	}
}
