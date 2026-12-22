import "reflect-metadata";
import { ARCHITECTURES } from "../../../../../src/app/constants/architectures.js";
import { generateProject } from "../../../../helpers/generate-project.js";

const everything = (architecture: (typeof ARCHITECTURES)[number]) =>
	generateProject({
		architecture,
		nestVersion: "12",
		docker: true,
		logger: "pino",
		packageJson: { name: "app", nodeVersion: "24", description: "" },
		modules: [
			"config",
			"authentication",
			"mail",
			"typeorm",
			"webhooks",
			"outbox",
			"bullmq",
			"locks",
			"schedule",
			"repl",
			"health"
		],
		moduleOptions: {
			typeorm: { database: "postgres", extensions: ["migrations", "list-pagination"] },
			webhooks: { webhookStore: "typeorm", extensions: ["webhook-routes"] },
			outbox: { outboxStore: "typeorm" }
		}
	});

describe("architecture", () => {
	it("puts the files of big modules in folders by role, and leaves the small ones flat", async () => {
		const { errors, paths } = await everything("feature");

		expect(errors).toEqual([]);
		expect(paths).toEqual(
			expect.arrayContaining([
				"src/modules/auth/controllers/auth.controller.ts",
				"src/modules/auth/services/credentials.service.ts",
				"src/modules/auth/repositories/users.repository.ts",
				"src/modules/auth/entities/user.entity.ts",
				"src/modules/auth/dto/sign-up.dto.ts",
				"src/modules/locks/locks.module.ts"
			])
		);
	});

	it("puts the layers at the top of src with Hexagonal, with ports in the domain and adapters around it", async () => {
		const { paths, file } = await everything("hexagonal");

		expect(paths).toEqual(
			expect.arrayContaining([
				"src/adapters/inbound/auth/auth.controller.ts",
				"src/adapters/inbound/auth/dto/sign-up.dto.ts",
				"src/core/application/auth/credentials.service.ts",
				"src/core/domain/auth/user.entity.ts",
				"src/core/domain/auth/users.repository.ts",
				"src/adapters/outbound/auth/typeorm-users.repository.ts",
				"src/adapters/outbound/auth/user-account.entity.ts",
				"src/adapters/outbound/mail/mail.service.ts",
				"src/adapters/outbound/database/typeorm/data-source.ts",
				"src/modules/auth/auth.module.ts",
				"src/shared/guards/admin-token.guard.ts"
			])
		);
		const auth = file("src/modules/auth/auth.module.ts");
		expect(auth).toContain('from "../../adapters/inbound/auth/auth.controller"');
		expect(auth).toContain("{ provide: UsersRepository, useClass: TypeOrmUsersRepository }");
		expect(file("src/core/domain/auth/users.repository.ts")).toContain("export abstract class UsersRepository {");
		// Only types: the transaction of the account and its mail is still an EntityManager of TypeORM
		expect(file("src/core/domain/auth/users.repository.ts")).not.toMatch(
			/@nestjs\/typeorm|InjectRepository|^import \{/m
		);
		expect(file("src/adapters/outbound/auth/typeorm-users.repository.ts")).toContain(
			"export class TypeOrmUsersRepository implements UsersRepository"
		);
		expect(file("src/core/application/auth/credentials.service.ts")).toContain(
			'from "../../domain/auth/users.repository"'
		);
		expect(
			paths.filter((path) => path.startsWith("src/modules/") && !/\.(module|constants)\.ts$|index\.ts$/.test(path))
		).toEqual([]);
	});

	it("puts the layers at the top of src with Clean Architecture, and the infrastructure of the application apart", async () => {
		const { paths, file } = await everything("clean");

		expect(paths).toEqual(
			expect.arrayContaining([
				"src/presentation/auth/auth.controller.ts",
				"src/application/auth/credentials.service.ts",
				"src/domain/auth/users.repository.ts",
				"src/infrastructure/auth/typeorm-users.repository.ts",
				"src/infrastructure/mail/mail.service.ts",
				"src/infrastructure/database/typeorm/data-source.ts",
				"src/shared/guards/admin-token.guard.ts",
				"src/modules/auth/auth.module.ts"
			])
		);
		expect(paths.filter((path) => path.startsWith("src/database/") || path.startsWith("src/common/"))).toEqual([]);
		expect(file("src/app/app.module.ts")).toContain("../infrastructure/mail/mail.module");
	});

	it.each(ARCHITECTURES)("leaves no import pointing at a file that moved (%s)", async (architecture) => {
		const { paths, file } = await everything(architecture);
		const sources = new Set(paths.filter((path) => path.endsWith(".ts")).map((path) => path.replace(/\.ts$/, "")));

		const broken = paths
			.filter((path) => path.startsWith("src/") && path.endsWith(".ts"))
			.flatMap((path) =>
				[...file(path).matchAll(/from "((?:\.{1,2}|@)\/[^"]+)"/g)].flatMap(([, specifier]) => {
					const base = specifier.startsWith("@/")
						? `src/${specifier.slice(2)}`
						: new URL(specifier, `file:///${path}`).pathname.slice(1);
					return sources.has(base) || sources.has(`${base}/index`) ? [] : [`${path} → ${specifier}`];
				})
			);
		expect(broken).toEqual([]);
	});
});
