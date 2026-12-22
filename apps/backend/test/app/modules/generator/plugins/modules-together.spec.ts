import { generateProject } from "../../../../helpers/generate-project.js";

const packageJson = { name: "my-app", nodeVersion: "24", description: "" } as const;
const AUTH = "src/modules/auth";
const MAIL = "src/modules/mail";

describe("modules together", () => {
	it("comes without any business module", async () => {
		const { errors, paths } = await generateProject({
			modules: ["typeorm", "cache", "bullmq", "event-emitter", "cqrs", "locks", "idempotency", "outbox", "schedule"],
			docker: true
		});
		expect(errors).toEqual([]);
		const modules = paths.flatMap((path) => path.match(/^src\/modules\/([^/]+)/)?.[1] ?? []);
		expect([...new Set(modules)].sort()).toEqual(["idempotency", "locks", "outbox", "queue"]);
	});

	describe("mail", () => {
		it("sends directly when there is nothing to send through", async () => {
			const { errors, file, paths } = await generateProject({ modules: ["mail"] });
			expect(errors).toEqual([]);
			expect(file(`${MAIL}/mail.service.ts`)).toContain("this.mailer.send(");
			expect(paths).not.toContain(`${MAIL}/mail.processor.ts`);
		});

		it("goes through a queue with BullMQ, shown in Bull Board", async () => {
			const { errors, file } = await generateProject({
				modules: ["mail", "bullmq"],
				docker: true,
				moduleOptions: { bullmq: { extensions: ["board"] } }
			});
			expect(errors).toEqual([]);
			expect(file(`${MAIL}/mail.module.ts`)).toContain("BullModule.registerQueue({ name: MAIL_QUEUE })");
			expect(file(`${MAIL}/mail.module.ts`)).toContain("BullBoardModule.forFeature({ name: MAIL_QUEUE");
			expect(file(`${MAIL}/mail.processor.ts`)).toContain("@Processor(MAIL_QUEUE");
		});

		it("can be saved in a transaction with the outbox", async () => {
			const { errors, file } = await generateProject({
				modules: ["mail", "outbox", "typeorm"],
				docker: true,
				moduleOptions: { outbox: { outboxStore: "typeorm" } }
			});
			expect(errors).toEqual([]);
			expect(file(`${MAIL}/mail.service.ts`)).toContain("sendAfterCommit");
			expect(file(`${MAIL}/mail.service.ts`)).toContain("EntityManager");
		});
	});

	describe("accounts and mail", () => {
		const base = { nestVersion: "12" as const, packageJson, docker: true };

		it("has neither mails nor the password routes without the mail module", async () => {
			const { file, paths } = await generateProject({ ...base, modules: ["authentication"] });
			expect(paths).not.toContain(`${AUTH}/password.controller.ts`);
			expect(file(`${AUTH}/auth.module.ts`)).not.toContain("passwordReset");
			expect(file(".env")).not.toContain("PASSWORD_RESET_URL");
		});

		it("welcomes new accounts and resets passwords by link, kept in Redis", async () => {
			const { errors, file } = await generateProject({ ...base, modules: ["authentication", "mail", "config"] });
			expect(errors).toEqual([]);
			expect(file(`${AUTH}/credentials.service.ts`)).toContain("void this.welcome(user);");
			expect(file(`${AUTH}/auth.module.ts`)).toContain("passwordReset: { url: config.passwordResetUrl }");
			expect(file(`${AUTH}/auth.module.ts`)).toContain("RedisEmailTokenStore");
			expect(file("src/config/auth.config.ts")).toContain("PASSWORD_RESET_URL");
			expect(file("src/assets/mail/password-reset.html")).toContain("{{ url }}");
		});

		it("keeps a session store with JWT alone, which the password reset asks for", async () => {
			const jwt = { moduleOptions: { authentication: { methods: ["jwt"] } } };
			const withMail = await generateProject({ ...base, ...jwt, modules: ["authentication", "mail"] });
			const alone = await generateProject({ ...base, ...jwt, modules: ["authentication"] });

			expect(withMail.file(`${AUTH}/auth.module.ts`)).toContain("RedisSessionStore");
			expect(alone.file(`${AUTH}/auth.module.ts`)).not.toContain("RedisSessionStore");
		});

		it("saves the account and its mail in one transaction when both are in TypeORM", async () => {
			const { errors, file } = await generateProject({
				...base,
				modules: ["authentication", "mail", "outbox", "typeorm"],
				moduleOptions: { outbox: { outboxStore: "typeorm" } }
			});
			expect(errors).toEqual([]);
			expect(file(`${AUTH}/credentials.service.ts`)).toContain("this.mail.sendAfterCommit(manager, WelcomeMail");
			expect(file(`${AUTH}/users.repository.ts`)).toContain("public within(manager: EntityManager)");
		});

		it.each([
			["single", "{ default: { limit: 10"],
			["tiered", "{ [ThrottlerName.LONG]: { limit: 10"]
		])("limits the attempts on the open routes with %s limits", async (limits, constant) => {
			const { file } = await generateProject({
				...base,
				modules: ["authentication", "mail", "throttler"],
				moduleOptions: { throttler: { limits }, authentication: { methods: ["session", "jwt"] } }
			});
			expect(file(`${AUTH}/auth.constants.ts`)).toContain(constant);
			expect(file(`${AUTH}/auth.controller.ts`).match(/@Throttle\(AUTH_ATTEMPTS\)/g)).toHaveLength(2);
			expect(file(`${AUTH}/password.controller.ts`).match(/@Throttle\(AUTH_ATTEMPTS\)/g)).toHaveLength(2);
			expect(file(`${AUTH}/tokens.controller.ts`)).toContain("@Throttle(AUTH_ATTEMPTS)");
		});

		it.each([
			["typeorm", "user-account.entity.ts", "src/database/typeorm/migrations/1790000000009-Users.ts"],
			["drizzle", "users.schema.ts", "src/database/drizzle/migrations/0000_initial.sql"],
			["prisma-standalone", "users.repository.ts", "prisma/migrations/20260901000100_users/migration.sql"],
			["sequelize", "user.model.ts", `${AUTH}/user.model.ts`],
			["mongoose", "user.schema.ts", `${AUTH}/user.schema.ts`]
		] as const)("keeps the accounts in %s, with roles only when there are policies", async (orm, name, table) => {
			const generate = (authorization: boolean) =>
				generateProject({
					...base,
					modules: [orm, "authentication", ...(authorization ? (["authorization"] as const) : [])]
				});
			const [plain, withRoles] = await Promise.all([generate(false), generate(true)]);

			expect(plain.errors).toEqual([]);
			expect(withRoles.errors).toEqual([]);
			expect(plain.file(table)).not.toContain("roles");
			expect(withRoles.file(table)).toContain("roles");
			expect(plain.paths).toContain(`${AUTH}/${name}`);
			expect(plain.file(`${AUTH}/users.repository.ts`)).not.toContain("new Map");
			expect(plain.file(`${AUTH}/user.entity.ts`)).not.toContain("passwordHash");
		});

		it("gives Drizzle Kit a snapshot of the accounts", async () => {
			const { file } = await generateProject({ ...base, modules: ["drizzle", "authentication"] });
			const { tables } = JSON.parse(file("src/database/drizzle/migrations/meta/0000_snapshot.json"));
			expect(Object.keys(tables)).toEqual(["public.users"]);
			expect(file("src/database/drizzle/schema.ts")).toContain("auth/users.schema");
		});

		it("locks the migrations of SQL Server with the name Prisma looks for", async () => {
			const { file } = await generateProject({
				...base,
				modules: ["prisma-standalone", "authentication"],
				moduleOptions: { "prisma-standalone": { database: "sqlserver" } }
			});
			expect(file("prisma/migrations/migration_lock.toml")).toContain('provider = "mssql"');
			expect(file("docker/app/Dockerfile")).toContain("prisma migrate deploy");
		});
	});

	it("shares one Redis client among the modules, checked by the health route", async () => {
		const { errors, file, paths } = await generateProject({
			modules: ["authentication", "throttler", "locks", "idempotency", "health"],
			nestVersion: "12",
			packageJson,
			docker: true,
			moduleOptions: { throttler: { storage: "redis" } }
		});
		expect(errors).toEqual([]);
		const clients = paths.filter((path) => file(path).includes("new Redis("));
		expect(clients).toEqual(["src/database/redis/redis.module.ts"]);
		expect(file("src/app/app.module.ts").match(/import \{ RedisModule \}/g)).toHaveLength(1);
		expect(file("src/modules/health/health.controller.ts")).toContain('this.indicators.check("redis")');
	});

	it("never limits the health route, whatever the names of the limits", async () => {
		const health = async (limits: string) => {
			const { file } = await generateProject({
				modules: ["health", "throttler"],
				moduleOptions: { throttler: { limits } }
			});
			return file("src/modules/health/health.controller.ts");
		};
		expect(await health("single")).toContain("@SkipThrottle()");
		expect(await health("tiered")).toContain("@SkipThrottle(EVERY_LIMIT)");
	});

	it("checks RabbitMQ with the options the transport was opened with", async () => {
		const { errors, file } = await generateProject({
			modules: ["microservices", "health"],
			docker: true,
			moduleOptions: { microservices: { transport: "rabbitmq" } }
		});
		expect(errors).toEqual([]);
		expect(file("src/modules/health/health.controller.ts")).toContain("microserviceOptions()");
		expect(file("src/bootstrap/microservices.ts")).toContain("microserviceOptions()");
	});

	it("joins the jobs to the traces with OpenTelemetry", async () => {
		const { errors, file, packages } = await generateProject({
			modules: ["bullmq", "opentelemetry"],
			packageJson,
			docker: true
		});
		expect(errors).toEqual([]);
		expect(packages).toContain("bullmq-otel");
		expect(file("src/modules/queue/queue.module.ts")).toContain("telemetry: new BullMQOtel(");
	});

	it("explains each module in the README, before how to run the tests", async () => {
		const { file } = await generateProject({ modules: ["cache", "bullmq"], docker: true, testRunner: "vitest" });
		const readme = file("README.md");
		expect(readme.indexOf("## Modules")).toBeGreaterThan(-1);
		expect(readme.indexOf("## Modules")).toBeLessThan(readme.indexOf("## Run tests"));
		expect(readme).toContain("### Cache");
		expect(readme).toContain("@Processor(");
	});
});
