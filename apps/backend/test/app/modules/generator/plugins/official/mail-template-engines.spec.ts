import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

const project = (templateEngine: string) =>
	generateProject({
		nestVersion: "12",
		packageJson: { name: "app", nodeVersion: "24", description: "" },
		modules: ["mail", "authentication", "typeorm"],
		moduleOptions: {
			mail: { templateEngine },
			typeorm: { database: "sqlite" },
			authentication: { sessionStore: "memory" }
		}
	});

describe("mail template engines", () => {
	it.each([
		["handlebars", "hbs", "new HandlebarsTemplateEngine(", "{{ email }}"],
		["ejs", "ejs", "new EjsTemplateEngine(", "<%= email %>"],
		["pug", "pug", "new PugTemplateEngine(", "#{email}"]
	])("writes every template of %s in its syntax", async (engine, extension, instance, value) => {
		const { errors, file, packages, paths } = await project(engine);

		expect(errors).toEqual([]);
		expect(packages).toContain(engine);
		expect(file("src/modules/mail/mail.module.ts")).toContain(instance);
		expect(file("src/modules/mail/mail.module.ts")).not.toContain("FileTemplateEngine");
		expect(file(`src/assets/mail/welcome.${extension}`)).toContain(value);
		for (const name of ["layout", "partials/signature", "password-reset"]) {
			expect(paths).toContain(`src/assets/mail/${name}.${extension}`);
		}
		expect(paths.filter((path) => path.startsWith("src/assets/mail/") && path.endsWith(".html"))).toEqual([]);
	});

	it("keeps the native engine, with no package, by default", async () => {
		const { file, packages } = await project("native");

		expect(file("src/modules/mail/mail.module.ts")).toContain("new FileTemplateEngine(");
		expect(file("src/assets/mail/password-reset.html")).toContain('<a href="{{ url }}">{{ url }}</a>');
		expect(packages.filter((name) => ["handlebars", "ejs", "pug"].includes(name))).toEqual([]);
	});

	it("registers the helpers of Handlebars", async () => {
		const { file } = await project("handlebars");

		expect(file("src/modules/mail/mail.helpers.ts")).toContain("currency:");
		expect(file("src/modules/mail/handlebars-template.engine.ts")).toContain("registerHelper(mailHelpers)");
	});
});
