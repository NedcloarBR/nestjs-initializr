import "reflect-metadata";
import { generateProject } from "../../../../helpers/generate-project.js";

describe("module options", () => {
	describe("mail.providers", () => {
		it("writes a transport per chosen provider, next to the file transport", async () => {
			const { errors, file } = await generateProject({
				modules: ["mail", "config"],
				moduleOptions: { mail: { providers: ["resend", "ses"] } }
			});

			expect(errors).toEqual([]);
			const transport = file("src/modules/mail/mail.transport.ts");
			expect(transport).toContain('case "resend":');
			expect(transport).toContain("new SesTransport()");
			expect(transport).not.toContain("SmtpTransport");
			expect(file("src/modules/mail/mail.constants.ts")).toContain('["file","resend","ses"]');
		});

		it("adds Mailpit only when SMTP is chosen", async () => {
			const withSmtp = await generateProject({ modules: ["mail"], docker: true });
			const withoutSmtp = await generateProject({
				modules: ["mail"],
				docker: true,
				moduleOptions: { mail: { providers: ["postmark"] } }
			});

			expect(withSmtp.file("docker-compose.yml")).toContain("mailpit");
			expect(withoutSmtp.file("docker-compose.yml")).not.toContain("mailpit");
		});
	});

	describe("storage.drivers", () => {
		it("leaves the /files route and the volume out with S3 alone", async () => {
			const { errors, paths, file } = await generateProject({
				modules: ["storage"],
				nestVersion: "12",
				docker: true,
				moduleOptions: { storage: { drivers: ["s3"] } }
			});

			expect(errors).toEqual([]);
			expect(paths).not.toContain("src/modules/files/files.controller.ts");
			expect(file("src/modules/files/storage.options.ts")).toContain("new S3Disk(");
			expect(file("src/modules/files/storage.options.ts")).not.toContain("LocalDisk");
			expect(file(".env")).toContain("STORAGE_DRIVER=s3");
		});
	});

	describe("authentication", () => {
		it("issues JWTs kept in memory, with demo accounts and no Redis", async () => {
			const { errors, paths, packages, file } = await generateProject({
				modules: ["authentication"],
				nestVersion: "12",
				docker: true,
				moduleOptions: { authentication: { methods: ["jwt"], sessionStore: "memory", seed: ["demo-accounts"] } }
			});

			expect(errors).toEqual([]);
			expect(packages).not.toContain("ioredis");
			expect(file("docker-compose.yml")).not.toContain("redis:");
			expect(file("src/modules/auth/auth.module.ts")).toContain("allowInMemoryStorage: true");
			expect(file("src/modules/auth/auth.controller.ts")).toContain("this.tokenService.issue(");
			expect(paths).toContain("src/modules/auth/jwt-auth.provider.ts");
			expect(paths).toContain("src/modules/auth/demo-accounts.seeder.ts");
			expect(paths).not.toContain("src/modules/auth/session-auth.provider.ts");
			expect(paths).not.toContain("src/bootstrap/security.ts");
			expect(file(".env")).toMatch(/^JWT_SECRET=.{32,}$/m);
		});

		it("puts the JWT after the session cookie, with both Redis stores", async () => {
			const { file } = await generateProject({
				modules: ["authentication", "config"],
				nestVersion: "12",
				moduleOptions: { authentication: { methods: ["session", "jwt"] } }
			});

			expect(file("src/modules/auth/jwt-auth.provider.ts")).toContain("registry.registerProvider(this, { order: 1 });");
			expect(file("src/modules/auth/redis-refresh-token.store.ts")).toContain(
				"registerSource({ refreshTokens: this })"
			);
			expect(file("src/modules/auth/auth.module.ts")).toContain("inject: [authConfig.KEY]");
			expect(file("src/config/auth.config.ts")).toContain("public JWT_SECRET!: string;");
		});

		it("keeps the DTOs in a dto folder with an index", async () => {
			const { file } = await generateProject({ modules: ["authentication", "authorization"], nestVersion: "12" });

			expect(file("src/modules/auth/dto/index.ts")).toContain('export * from "./sign-up.dto";');
			expect(file("src/modules/auth/dto/sign-up.dto.ts")).toContain("@IsEmail()");
		});
	});

	describe("health.indicators", () => {
		it("checks only what was chosen", async () => {
			const { file } = await generateProject({
				modules: ["health", "typeorm"],
				moduleOptions: { health: { indicators: ["disk"] } }
			});

			const controller = file("src/modules/health/health.controller.ts");
			expect(controller).toContain("this.disk.checkStorage(");
			expect(controller).not.toContain("checkHeap");
			expect(controller).not.toContain("pingCheck");
			expect(file("src/modules/health/health.constants.ts")).toContain("DISK_THRESHOLD_PERCENT");
		});
	});

	describe("throttler", () => {
		it("counts tiered limits in Redis, shared by every instance", async () => {
			const { errors, file, packages } = await generateProject({
				modules: ["throttler", "config"],
				docker: true,
				moduleOptions: { throttler: { limits: "tiered", storage: "redis" } }
			});

			expect(errors).toEqual([]);
			expect(packages).toContain("ioredis");
			expect(file("src/modules/throttler/throttler.constants.ts")).toContain("export enum ThrottlerName");
			const module = file("src/modules/throttler/throttler.module.ts");
			expect(module).toContain("throttlers: THROTTLER_LIMITS");
			expect(module).toContain("new RedisThrottlerStorage(redis)");
			expect(file(".env")).not.toContain("THROTTLE_LIMIT");
		});
	});

	describe("bullmq.extensions", () => {
		it("serves Bull Board behind Basic auth", async () => {
			const { errors, file, packages } = await generateProject({
				modules: ["bullmq"],
				mainType: "fastify",
				moduleOptions: { bullmq: { extensions: ["board"] } }
			});

			expect(errors).toEqual([]);
			expect(packages).toEqual(expect.arrayContaining(["@bull-board/nestjs", "@bull-board/fastify"]));
			expect(file("src/modules/queue/queue.module.ts")).toContain("middleware: boardAuth");
			expect(file(".env")).toMatch(/^BULL_BOARD_PASSWORD=.+$/m);
		});
	});

	it.each([
		["schedule", "ScheduleModule.forRoot()", "@nestjs/schedule"],
		["event-emitter", "EventEmitterModule.forRoot({ wildcard: true })", "@nestjs/event-emitter"],
		["cqrs", "CqrsModule.forRoot()", "@nestjs/cqrs"]
	] as const)("registers %s straight in AppModule", async (name, entry, pkg) => {
		const { file } = await generateProject({ modules: [name] });

		expect(file("src/app/app.module.ts")).toContain(entry);
		expect(file("src/app/app.module.ts")).toContain(`from "${pkg}"`);
	});

	describe("locks.lockStore", () => {
		it("keeps the leases in Redis by default", async () => {
			const { errors, paths, file } = await generateProject({ modules: ["locks"], docker: true });

			expect(errors).toEqual([]);
			expect(paths).toContain("src/modules/locks/redis-lock.store.ts");
			expect(file("src/modules/locks/locks.module.ts")).toContain("RedisLockStore");
			expect(file("src/app/app.module.ts")).toContain("DistributedLocksModule");
			expect(file("docker-compose.yml")).toContain("redis");
		});

		it("keeps them in PostgreSQL through TypeORM, with the migration", async () => {
			const { errors, paths, file } = await generateProject({
				modules: ["locks", "typeorm"],
				docker: true,
				moduleOptions: { locks: { lockStore: "typeorm" } }
			});

			expect(errors).toEqual([]);
			expect(paths).toContain("src/database/typeorm/migrations/1790000000000-Locks.ts");
			expect(paths).not.toContain("src/modules/locks/redis-lock.store.ts");
			expect(file("src/modules/locks/locks.module.ts")).toContain("TypeOrmModule.forFeature([LockEntity])");
			expect(file("package.json")).not.toContain("ioredis");
		});

		it("allows the memory store for a single instance", async () => {
			const { errors, file } = await generateProject({
				modules: ["locks"],
				moduleOptions: { locks: { lockStore: "memory" } }
			});

			expect(errors).toEqual([]);
			expect(file("src/modules/locks/locks.module.ts")).toContain("allowInMemoryStorage: true");
		});
	});

	describe("typeorm.extensions", () => {
		const ALL = ["migrations", "seeds", "transactions", "list-pagination", "snake-naming"];

		it("writes the migrations CLI, seeds, transactions, pagination and snake_case naming", async () => {
			const { errors, paths, file, packages, scripts } = await generateProject({
				modules: ["typeorm"],
				docker: true,
				moduleOptions: { typeorm: { extensions: ALL } }
			});

			expect(errors).toEqual([]);
			expect(paths).toEqual(
				expect.arrayContaining([
					"src/database/typeorm/data-source.ts",
					"src/database/typeorm/seeds/run-seeders.ts",
					"src/common/pagination/paginate.ts"
				])
			);
			const module = file("src/database/typeorm/typeorm.module.ts");
			expect(module).toContain("synchronize: false");
			expect(module).toContain("namingStrategy: new SnakeNamingStrategy()");
			expect(module).toContain("TransactionsModule");
			expect(scripts).toEqual(
				expect.arrayContaining(["db:migration:generate", "db:migrate", "db:migration:revert", "db:seed"])
			);
			expect(packages).toContain("@nestjs-cls/transactional-adapter-typeorm");
		});

		it("keeps the plain module, synchronized outside production, without extensions", async () => {
			const { errors, paths, file } = await generateProject({
				modules: ["typeorm"],
				docker: true,
				moduleOptions: { typeorm: { extensions: [] } }
			});

			expect(errors).toEqual([]);
			expect(paths.filter((path) => path.startsWith("src/modules/products"))).toEqual([]);
			expect(paths).not.toContain("src/database/typeorm/data-source.ts");
			expect(file("src/database/typeorm/typeorm.module.ts")).toContain("synchronize: !(");
			expect(file("src/app/app.module.ts")).not.toContain("ProductsModule");
		});

		it("lets mysql2 fetch the RSA key of MySQL, which TypeORM drops from the URL", async () => {
			const { file } = await generateProject({
				modules: ["typeorm"],
				docker: true,
				moduleOptions: { typeorm: { database: "mysql", extensions: ["migrations"] } }
			});

			expect(file("src/database/typeorm/typeorm.module.ts")).toContain("extra: { allowPublicKeyRetrieval: true }");
			expect(file("src/database/typeorm/data-source.ts")).toContain("extra: { allowPublicKeyRetrieval: true }");
		});

		it("caps nestjs-cls on Node.js 20 only", async () => {
			const project = (nodeVersion: "20" | "24") =>
				generateProject({
					modules: ["typeorm"],
					docker: true,
					nestVersion: "12",
					packageJson: { name: "app", nodeVersion },
					moduleOptions: { typeorm: { extensions: ["transactions"] } }
				});

			expect((await project("20")).version("nestjs-cls")).toBe("^6.3.1");
			expect((await project("24")).version("nestjs-cls")).toBe("^7.1.0");
		});
	});

	describe("idempotency", () => {
		it("keeps the records in Redis by default", async () => {
			const { errors, file, packages } = await generateProject({ modules: ["idempotency"], docker: true });

			expect(errors).toEqual([]);
			expect(packages).toEqual(expect.arrayContaining(["@nestjs/idempotency", "ioredis"]));
			expect(file("src/modules/idempotency/idempotency.module.ts")).toContain("RedisIdempotencyStore");
		});

		it("keeps them in PostgreSQL through TypeORM, with the migration and the pruning job", async () => {
			const { errors, paths, file } = await generateProject({
				modules: ["idempotency", "typeorm"],
				moduleOptions: {
					idempotency: { idempotencyStore: "typeorm" },
					typeorm: { database: "postgres" }
				}
			});

			expect(errors).toEqual([]);
			expect(paths).toContain("src/database/typeorm/migrations/1790000000002-IdempotencyKeys.ts");
			expect(file("src/modules/idempotency/idempotency-prune.job.ts")).toContain('@ScheduledJob("idempotency-prune"');
			expect(file("src/app/app.module.ts")).toContain("ScheduleModule.forRoot()");
		});

		it("separates the keys per user with authentication", async () => {
			const { errors, file } = await generateProject({
				modules: ["authentication", "authorization", "resilience", "idempotency"],
				nestVersion: "12",
				moduleOptions: { idempotency: { idempotencyStore: "memory" } }
			});

			expect(errors).toEqual([]);
			expect(file("src/modules/idempotency/idempotency.module.ts")).toMatch(
				/scope: \{\s*http: userScope,\s*graphql: userScope,?\s*\}/
			);

			// The interceptor of the module imported first runs outermost
			const appModule = file("src/app/app.module.ts");
			const imported = appModule.slice(appModule.indexOf("imports: ["));
			const order = ["AppIdempotencyModule", "AuthModule", "AppResilienceModule"].map((name) => imported.indexOf(name));
			expect(order).not.toContain(-1);
			expect(order).toEqual([...order].sort((a, b) => a - b));
		});
	});

	describe("outbox", () => {
		it("keeps the messages in memory by default", async () => {
			const { errors, file, paths } = await generateProject({ modules: ["outbox"] });

			expect(errors).toEqual([]);
			expect(file("src/modules/outbox/outbox.module.ts")).toContain("new InMemoryOutboxStore()");
			expect(paths).not.toContain("src/modules/outbox/outbox-admin.controller.ts");
			expect(file("README.md")).toContain("InMemoryOutboxStore");
		});

		it.each([
			["postgres", "PostgresOutboxStore.migrationSql()"],
			["mysql", "MySqlOutboxStore.migrationStatements()"],
			["mariadb", "MySqlOutboxStore.migrationStatements()"]
		])("joins the transactions of TypeORM on %s, with the migration", async (database, migration) => {
			const { errors, file } = await generateProject({
				modules: ["outbox", "typeorm"],
				moduleOptions: { outbox: { outboxStore: "typeorm" }, typeorm: { database } }
			});

			expect(errors).toEqual([]);
			expect(file("src/modules/outbox/outbox.module.ts")).toContain(
				"executor: fromTypeOrm(dataSource), migrate: false"
			);
			expect(file("src/database/typeorm/migrations/1790000000003-Outbox.ts")).toContain(migration);
		});

		it("protects the dead letters with a random token, also with authentication", async () => {
			const { errors, file } = await generateProject({
				modules: ["outbox", "authentication"],
				nestVersion: "12",
				moduleOptions: { outbox: { extensions: ["dead-letters"] } }
			});

			expect(errors).toEqual([]);
			const controller = file("src/modules/outbox/outbox-admin.controller.ts");
			expect(controller).toContain('@UseGuards(AdminTokenGuard("OUTBOX_ADMIN_TOKEN"))');
			expect(controller.match(/@Public\(\)/g)).toHaveLength(1);
			expect(file(".env")).toMatch(/OUTBOX_ADMIN_TOKEN=\S{20,}/);
		});
	});

	describe("workflows", () => {
		it("comes with the retention workflow, in memory", async () => {
			const { errors, file, packages } = await generateProject({ modules: ["workflows"] });

			expect(errors).toEqual([]);
			expect(packages).toContain("@nestjs/workflows");
			expect(file("src/modules/workflows/workflows.module.ts")).toContain("allowInMemoryStorage: true");
			expect(file("src/modules/workflows/workflows.module.ts")).toContain("RetentionWorkflow");
		});

		it.each([
			["postgres", "PostgresWorkflowStore.migrationSql()"],
			["mysql", "MySqlWorkflowStore.migrationStatements()"]
		])("keeps the instances in TypeORM on %s, with the migration", async (database, migration) => {
			const { errors, file, paths } = await generateProject({
				modules: ["workflows", "typeorm"],
				moduleOptions: { workflows: { workflowStore: "typeorm", extensions: [] }, typeorm: { database } }
			});

			expect(errors).toEqual([]);
			const module = file("src/modules/workflows/workflows.module.ts");
			expect(module).toContain("executor: fromTypeOrm(dataSource), migrate: false");
			expect(module).not.toContain("allowInMemoryStorage");
			expect(file("src/database/typeorm/migrations/1790000000005-Workflows.ts")).toContain(migration);
			expect(paths).not.toContain("src/modules/workflows/retention.workflow.ts");
		});
	});

	describe("webhooks", () => {
		const metadata = { nestVersion: "12" as const, packageJson: { name: "app", nodeVersion: "24" as const } };

		it("turns on the outbox, and keeps the raw body that incoming webhooks are verified on", async () => {
			const { errors, file, packages } = await generateProject({ ...metadata, modules: ["webhooks"] });

			expect(errors).toEqual([]);
			expect(packages).toEqual(expect.arrayContaining(["@nestjs/webhooks", "@nestjs/outbox"]));
			expect(file("src/main.ts")).toContain("rawBody: true");
			expect(file("src/app/app.module.ts")).toContain("AppOutboxModule");
			expect(file("src/common/guards/admin-token.guard.ts")).toContain("process.env[variable]");
			expect(file("src/modules/webhooks/webhook-endpoints.controller.ts")).toContain(
				'AdminTokenGuard("WEBHOOKS_ADMIN_TOKEN")'
			);
		});

		it("keeps the outbox in the database of the webhooks, whatever its own option says", async () => {
			const { errors, file, paths } = await generateProject({
				...metadata,
				modules: ["webhooks", "outbox", "typeorm"],
				moduleOptions: {
					webhooks: { webhookStore: "typeorm" },
					outbox: { outboxStore: "memory" },
					typeorm: { database: "mysql" }
				}
			});

			expect(errors).toEqual([]);
			expect(file("src/modules/outbox/outbox.module.ts")).toContain("MySqlOutboxStore");
			expect(file("src/database/typeorm/migrations/1790000000006-Webhooks.ts")).toContain(
				"MySqlWebhookStore.migrationStatements()"
			);
			// The package never deletes its log by itself
			expect(paths).toContain("src/modules/webhooks/webhook-prune.job.ts");
		});

		it("is refused on NestJS 11", async () => {
			const { errors } = await generateProject({ nestVersion: "11", modules: ["webhooks"] });
			expect(errors).toContain('Plugin "webhooks" does not support NestJS 11');
		});

		it("is refused on Node.js 20, which lacks a function the package imports", async () => {
			const { errors } = await generateProject({
				...metadata,
				modules: ["webhooks"],
				packageJson: { name: "app", nodeVersion: "20" }
			});
			expect(errors).toContain('Plugin "webhooks" does not support Node.js 20');
		});
	});

	describe("resilience.extensions", () => {
		it("comes with a preset and the breaker logger", async () => {
			const { errors, paths, file } = await generateProject({
				modules: ["resilience", "config"],
				nestVersion: "12"
			});

			expect(errors).toEqual([]);
			expect(paths).toContain("src/modules/resilience/resilience.logger.ts");
			expect(file("src/modules/resilience/resilience.options.ts")).toContain("ResiliencePreset.EXTERNAL_API");
			expect(file("src/app/app.module.ts")).toContain("AppResilienceModule");
		});

		it("registers only the module without extensions", async () => {
			const { errors, file } = await generateProject({
				modules: ["resilience"],
				nestVersion: "12",
				moduleOptions: { resilience: { extensions: [] } }
			});

			expect(errors).toEqual([]);
			expect(file("src/modules/resilience/resilience.module.ts")).not.toContain("ResilienceLogger");
		});
	});

	describe("mcp", () => {
		it("is behind an API key by default", async () => {
			const { errors, file, packages, paths } = await generateProject({ modules: ["mcp"], nestVersion: "12" });

			expect(errors).toEqual([]);
			expect(packages).toEqual(expect.arrayContaining(["@nestjs/mcp", "@modelcontextprotocol/server", "zod"]));
			expect(file("src/modules/mcp/mcp.module.ts")).toContain("decorators: [UseGuards(McpApiKeyGuard)]");
			expect(paths).not.toContain("src/stdio.ts");
		});

		it("checks the tokens of an identity provider with oauth, read from the config module", async () => {
			const { errors, file, packages, paths } = await generateProject({
				modules: ["mcp", "config", "authentication"],
				nestVersion: "12",
				moduleOptions: { mcp: { mcpAccess: "oauth", extensions: ["stdio"] } }
			});

			expect(errors).toEqual([]);
			expect(packages).toContain("@nestjs/authentication");
			const mcpModule = file("src/modules/mcp/mcp.module.ts");
			expect(mcpModule).toContain("inject: [mcpConfig.KEY]");
			expect(mcpModule).toContain("decorators: [Public()]");
			expect(file("src/config/mcp.config.ts")).toContain("MCP_JWKS_URL");
			expect(paths).toContain("src/stdio.ts");
			expect(paths).not.toContain("src/modules/mcp/mcp-api-key.guard.ts");
			expect(paths).not.toContain("src/modules/products/products.module.ts");
		});
	});

	describe("ai", () => {
		const onNode22 = { packageJson: { name: "my-app", nodeVersion: "22" as const, description: "" } };

		it("answers with the first provider of the list and falls back to the others, in any order they were chosen", async () => {
			const { errors, file, packages } = await generateProject({
				...onNode22,
				modules: ["ai"],
				nestVersion: "12",
				moduleOptions: { ai: { aiProviders: ["google", "anthropic"], extensions: [] } }
			});

			expect(errors).toEqual([]);
			expect(packages).toEqual(expect.arrayContaining(["@ai-sdk/anthropic", "@ai-sdk/google", "@nestjs/resilience"]));
			const aiModule = file("src/modules/ai/ai.module.ts");
			expect(aiModule).toContain(
				"[AiModel.DEFAULT]: { model: anthropic(AI_MODEL_IDS.ANTHROPIC.CAPABLE), fallback: [AiModel.GOOGLE] }"
			);
			expect(aiModule).toContain("[AiModel.GOOGLE]: google(AI_MODEL_IDS.GOOGLE.CAPABLE)");
			expect(aiModule).not.toContain("onUsage");
		});
	});

	describe("observe", () => {
		it("instruments main.ts, ignores the health checks and keeps the source code private by default", async () => {
			const { errors, file } = await generateProject({ modules: ["observe", "health", "bullmq"] });

			expect(errors).toEqual([]);
			expect(file("src/main.ts")).toContain("instrument: ObserveInstrument");
			const observeModule = file("src/modules/observe/observe.module.ts");
			expect(observeModule).toContain("ignore: IGNORED_ROUTES");
			expect(observeModule).toContain("sourceContext: false");
			expect(observeModule).not.toContain("forwardLogs");

			// Global modules shut down in reverse order: the last jobs are reported only if Observe is imported first
			const appModule = file("src/app/app.module.ts");
			const imported = appModule.slice(appModule.indexOf("imports: ["));
			expect(imported.indexOf("AppObserveModule")).toBeGreaterThan(-1);
			expect(imported.indexOf("AppObserveModule")).toBeLessThan(imported.indexOf("QueueModule"));
		});
	});

	describe("swagger with other modules", () => {
		it("documents how each module is called, and reads the DTOs while compiling", async () => {
			const { errors, file } = await generateProject({
				nestVersion: "12",
				packageJson: { name: "my-app", nodeVersion: "24", description: "" },
				modules: ["swagger", "authentication", "idempotency", "outbox", "throttler", "storage", "mcp"],
				moduleOptions: {
					authentication: { methods: ["session", "jwt"] },
					outbox: { outboxStore: "memory", extensions: ["dead-letters"] }
				}
			});

			expect(errors).toEqual([]);
			expect(JSON.parse(file("nest-cli.json")).compilerOptions.plugins).toEqual([
				{ name: "@nestjs/swagger", options: { classValidatorShim: true, introspectComments: true } }
			]);
			const setup = file("src/bootstrap/swagger.ts");
			for (const call of ["addBearerAuth()", "addCookieAuth(", '"admin-token")', "status: 429"]) {
				expect(setup).toContain(call);
			}
			expect(file("src/modules/outbox/outbox-admin.controller.ts")).toContain('@ApiSecurity("admin-token")');
			expect(file("src/modules/auth/auth.controller.ts")).toContain("@ApiSecurity({})");
			// Marked @Public() after it was generated
			expect(file("src/app/app.controller.ts")).toContain("@ApiSecurity({})");
			expect(file("src/modules/files/files.controller.ts")).toContain("@ApiExcludeController()");
			expect(file("src/modules/mcp/mcp.module.ts")).toContain("ApiExcludeController()");
		});

		it("adds nothing to the other modules without Swagger", async () => {
			const { file } = await generateProject({
				modules: ["outbox"],
				moduleOptions: { outbox: { extensions: ["dead-letters"] } }
			});

			expect(file("src/modules/outbox/outbox-admin.controller.ts")).not.toContain("@nestjs/swagger");
			expect(JSON.parse(file("nest-cli.json")).compilerOptions.plugins).toBeUndefined();
		});
	});

	describe("sentry and opentelemetry", () => {
		const packageJson = { name: "my-app", nodeVersion: "24", description: "" } as const;

		it("loads the SDKs before NestJS, OpenTelemetry first, in the scripts and in the container", async () => {
			const { errors, file } = await generateProject({
				packageJson,
				mainType: "fastify",
				docker: true,
				modules: ["config", "sentry", "opentelemetry"]
			});

			expect(errors).toEqual([]);
			const index = file("src/instrumentation/index.ts");
			expect(index.indexOf("./environment")).toBeLessThan(index.indexOf("./opentelemetry"));
			expect(index.indexOf("./opentelemetry")).toBeLessThan(index.indexOf("./sentry"));
			expect(file("docker/app/Dockerfile")).toContain(
				'CMD ["node", "--import", "./dist/instrumentation/index.js", "dist/main"]'
			);
			expect(file("docker-compose.yml")).toContain("OTEL_EXPORTER_OTLP_ENDPOINT=http://grafana:4318");

			const sentry = file("src/instrumentation/sentry.ts");
			expect(sentry).toContain("Sentry.openTelemetryIntegration()");
			expect(sentry).not.toContain("tracesSampleRate: Number");
			// Both SDKs register the same Fastify plugin, and the server does not start with two
			expect(sentry).toContain('name !== "Fastify"');
		});

		it("traces by itself without OpenTelemetry and keeps personal data out", async () => {
			const { file } = await generateProject({ modules: ["sentry", "health"] });

			const sentry = file("src/instrumentation/sentry.ts");
			expect(sentry).toContain("tracesSampleRate: Number");
			expect(sentry).toContain("ignoreSpans:");
			expect(sentry).toContain("httpBodies: []");
			expect(file(".env")).toContain("SENTRY_DSN=");
		});
	});
});
