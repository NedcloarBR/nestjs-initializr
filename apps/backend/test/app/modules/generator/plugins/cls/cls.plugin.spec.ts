import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const CONTEXT = "src/modules/context";

describe("ClsPlugin", () => {
	it("opens a context with an id for every request", async () => {
		const { errors, file, packages } = await generateProject({ modules: ["cls"] });

		expect(errors).toEqual([]);
		expect(packages).toContain("nestjs-cls");
		expect(file("src/app/app.module.ts")).toContain("ContextModule");
		expect(file(`${CONTEXT}/context.module.ts`)).toContain("idGenerator: requestId");
		expect(file(`${CONTEXT}/request-context.ts`)).not.toContain("runAsJob");
	});

	it("shares its context with the transactions of TypeORM instead of opening a second one", async () => {
		const typeorm = { database: "sqlite", extensions: ["transactions"] };
		const shared = await generateProject({ modules: ["cls", "typeorm"], moduleOptions: { typeorm } });
		const alone = await generateProject({ modules: ["typeorm"], moduleOptions: { typeorm } });

		expect(shared.file("src/database/typeorm/transactions.ts")).toContain("ClsModule.registerPlugins([");
		expect(alone.file("src/database/typeorm/transactions.ts")).toContain("ClsModule.forRoot({");
	});

	it("gives the mails of the queue a context", async () => {
		const { file } = await generateProject({ modules: ["cls", "mail", "bullmq"] });

		expect(file("src/modules/mail/mail.processor.ts")).toContain('runAsJob("mail"');
		expect(file(`${CONTEXT}/request-context.ts`)).toContain("export function runAsJob");
	});
});
