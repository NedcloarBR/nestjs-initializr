import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

describe("ReplPlugin", () => {
	it("starts the application without HTTP, keeping the history out of git", async () => {
		const { errors, file, scripts } = await generateProject({ modules: ["repl"] });

		expect(errors).toEqual([]);
		expect(file("src/repl.ts")).toContain("await repl(AppModule)");
		expect(file("src/repl.ts")).not.toContain("SchedulerRegistry");
		expect(scripts).toContain("repl");
		expect(file(".gitignore")).toContain(".repl_history");
		expect(file("README.md")).toContain("### REPL");
	});

	it("stops the jobs of the schedule, which the application already runs", async () => {
		const { file } = await generateProject({ modules: ["repl", "schedule"] });

		expect(file("src/repl.ts")).toContain("for (const job of scheduler.getCronJobs().values()) void job.stop();");
	});
});
