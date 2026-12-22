import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { when } from "../../../core/template-utils.js";

export const SCHEDULED_JOB_IMPORT = 'import { ScheduledJob } from "@/common/decorators/scheduled-job.decorator";';

export interface ScheduledJobSettings {
	/** Distributed locks: one instance runs the job */
	locks: boolean;
	/** Each run is a check-in of a Sentry monitor */
	sentry: boolean;
	/** Each run is a span */
	openTelemetry: boolean;
	/** Each run has a request context, with its name and an id */
	context: boolean;
}

const IN_SPAN = `
/** Each run is a trace of its own, with the queries and requests it made */
const InSpan = (name: string): MethodDecorator =>
  ((_target: object, _key: string | symbol, descriptor: PropertyDescriptor) => {
    const run = descriptor.value as (...args: unknown[]) => unknown;
    descriptor.value = function (this: unknown, ...args: unknown[]) {
      return withSpan(name, {}, () => run.apply(this, args));
    };
  }) as MethodDecorator;
`;

const IN_CONTEXT = `
/** What a run logs has its name and an id of its own */
const InContext = (name: string): MethodDecorator =>
  ((_target: object, _key: string | symbol, descriptor: PropertyDescriptor) => {
    const run = descriptor.value as (...args: unknown[]) => unknown;
    descriptor.value = function (this: unknown, ...args: unknown[]) {
      return runAsJob(name, () => run.apply(this, args));
    };
  }) as MethodDecorator;
`;

/** @Cron() and what the other modules add to it, so a job declares its name and time and nothing else */
export function scheduledJobTemplate({ locks, sentry, openTelemetry, context }: ScheduledJobSettings): GeneratedFile {
	const imports = [
		'import { applyDecorators } from "@nestjs/common";',
		...when(locks, 'import { OnOneInstance, WithoutOverlapping } from "@nestjs/locks";'),
		'import { Cron, type CronOptions } from "@nestjs/schedule";',
		...when(sentry, 'import { SentryCron } from "@sentry/nestjs";'),
		...when(context, 'import { runAsJob } from "@/modules/context/request-context";'),
		...when(openTelemetry, 'import { withSpan } from "@/modules/telemetry/with-span";')
	];
	const decorators = [
		...when(context, "InContext(name)"),
		...when(openTelemetry, "InSpan(name)"),
		...when(sentry, "// Sentry alerts when a run fails or never comes\n    SentryCron(name)"),
		...when(
			locks,
			"// Every instance fires the cron, and the one holding the lease runs it\n    OnOneInstance({ key: name })",
			"WithoutOverlapping()"
		),
		"Cron(cronTime, { ...options, name, waitForCompletion: true })"
	];
	return {
		name: "scheduled-job.decorator.ts",
		path: "src/common/decorators",
		content: `
${imports.join("\n")}
${context ? IN_CONTEXT : ""}${openTelemetry ? IN_SPAN : ""}
/**
 * @Cron() for the jobs of this project: a run that is still going is never started again${
		locks ? ", on any instance" : ""
 }.
 * ${
		locks
			? "The name is also the key of the lock: keep it when you rename the method"
			: "Every instance of the application runs the job: with more than one, add a lock"
 }
 */
export function ScheduledJob(name: string, cronTime: string, options: CronOptions = {}): MethodDecorator {
  return applyDecorators(
    ${decorators.join(",\n    ")}
  );
}
`.trim()
	};
}
