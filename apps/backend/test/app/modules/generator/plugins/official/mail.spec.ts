import { generateProject } from "../../../../../helpers/generate-project.js";

describe("mail module", () => {
	it("writes .eml files in development without Docker, from typed config", async () => {
		const { errors, packages, file } = await generateProject({ modules: ["mail", "config"] });

		expect(errors).toEqual([]);
		expect(packages).toContain("@nestjs/mail");
		expect(file(".env")).toContain("MAIL_TRANSPORT=file");
		expect(file("src/config/mail.config.ts")).toContain("public MAIL_FROM!: string;");
		expect(file("src/modules/mail/mail.module.ts")).toContain("inject: [mailConfig.KEY]");
		expect(file("src/assets/mail/layout.html")).toContain("{{{ body }}}");
		expect(file("nest-cli.json")).toContain("assets/**/*");
		expect(file("src/bootstrap/graceful-shutdown.ts")).toContain("app.enableShutdownHooks();");
	});

	it("sends through Mailpit in Docker, which has no STARTTLS", async () => {
		const { file } = await generateProject({ modules: ["mail"], docker: true });

		expect(file(".env")).toContain("MAIL_TRANSPORT=smtp");
		expect(file("docker-compose.yml")).toContain("image: axllent/mailpit:");
		expect(file("docker-compose.yml")).toContain("SMTP_STARTTLS=never");
		expect(file("src/modules/mail/mail.module.ts")).toContain("process.env.MAIL_TRANSPORT");
	});
});
