import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const DECORATOR = "src/common/decorators/scheduled-job.decorator.ts";

describe("SchedulePlugin", () => {
	it("registers the scheduler and a decorator for the jobs", async () => {
		const { file, packages, errors } = await generateProject({ modules: ["schedule"] });

		expect(errors).toEqual([]);
		expect(packages).toContain("@nestjs/schedule");
		expect(file("src/app/app.module.ts")).toContain("ScheduleModule.forRoot()");
		expect(file(DECORATOR)).toContain("Cron(");
		expect(file(DECORATOR)).not.toContain("OnOneInstance");
		expect(file("README.md")).toContain("@ScheduledJob(");
	});

	it("runs each job on one instance with locks, and reports it to Sentry", async () => {
		const { file, errors } = await generateProject({ modules: ["schedule", "locks", "sentry"] });

		expect(errors).toEqual([]);
		expect(file(DECORATOR)).toContain("OnOneInstance(");
		expect(file(DECORATOR)).toContain("SentryCron(");
	});
});
