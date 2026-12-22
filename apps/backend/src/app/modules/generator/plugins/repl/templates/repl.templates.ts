import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { UsageNote } from "../../../core/usage-notes.js";

/** Kept between sessions; in the container only /tmp is writable, so the Dockerfile points it there */
export const REPL_HISTORY = { file: ".repl_history", container: "/tmp/.repl_history" };

/** Started by `nest start --entryFile repl`, and by `node dist/repl.js` in the container */
export function replTemplate(schedule: boolean): GeneratedFile {
	const stopJobs = schedule
		? `

  // Jobs keep running in the application itself: here they would run a second time
  const scheduler: SchedulerRegistry = server.context.get(SchedulerRegistry);
  for (const job of scheduler.getCronJobs().values()) void job.stop();
  for (const name of scheduler.getIntervals()) scheduler.deleteInterval(name);
  for (const name of scheduler.getTimeouts()) scheduler.deleteTimeout(name);`
		: "";
	return {
		name: "repl.ts",
		path: "src",
		content: `
import { Logger } from "@nestjs/common";
import { repl } from "@nestjs/core";
${schedule ? 'import { SchedulerRegistry } from "@nestjs/schedule";\n' : ""}import { AppModule } from "./app/app.module";

/**
 * The application without its HTTP server, to call any provider by hand: get(MyService).method(), methods(MyService),
 * debug(). The repl script runs it here; docker:repl runs it inside the container
 */
async function bootstrap(): Promise<void> {
  const server = await repl(AppModule);
  server.setupHistory(process.env.REPL_HISTORY ?? "${REPL_HISTORY.file}", (error) => {
    if (error) new Logger("REPL").warn(\`The history is not kept: \${error.message}\`);
  });${stopJobs}
}

void bootstrap();
`.trim()
	};
}

export function replUsage(docker: boolean): UsageNote {
	const container = docker
		? " Inside the container, `docker:repl` opens it on the running image, like `artisan tinker`: the variables and services are those of the container."
		: "";
	return {
		title: "REPL",
		text: `The \`repl\` script starts the application without its HTTP server and opens a prompt where every provider can be called by hand.${container} \`get(Class)\` returns an instance, \`methods(Class)\` lists what it has, \`debug()\` shows the modules, and \`await\` works at the top level; \`.exit\` closes it.`
	};
}
