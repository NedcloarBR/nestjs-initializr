import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

describe("ThrottlerPlugin", () => {
	it("limits every route with a global guard", async () => {
		const { file, packages, errors } = await generateProject({ modules: ["throttler"] });

		expect(errors).toEqual([]);
		expect(packages).toContain("@nestjs/throttler");
		expect(file("src/modules/throttler/throttler.module.ts")).toContain(
			"provide: APP_GUARD, useClass: AppThrottlerGuard"
		);
		expect(file("src/modules/throttler/throttler.module.ts")).toContain(
			"limit: Number(process.env.THROTTLE_LIMIT ?? DEFAULT_THROTTLE_LIMIT)"
		);
		expect(file("src/common/guards/throttler.guard.ts")).not.toContain("GqlExecutionContext");
		expect(file("src/app/app.module.ts")).toContain("RateLimitModule");
	});

	it("reads the limit from the config module", async () => {
		const { file } = await generateProject({ modules: ["throttler", "config"] });

		expect(file("src/config/throttler.config.ts")).toContain("THROTTLE_LIMIT");
		expect(file("src/modules/throttler/throttler.module.ts")).toContain("inject: [throttlerConfig.KEY]");
		expect(file(".env")).toContain("THROTTLE_TTL=60000");
	});

	it("limits GraphQL requests too", async () => {
		const { file } = await generateProject({ modules: ["throttler", "graphql"] });

		expect(file("src/common/guards/throttler.guard.ts")).toContain('["http", "graphql"]');
		expect(file("src/common/guards/throttler.guard.ts")).toContain("GqlExecutionContext");
	});
});
