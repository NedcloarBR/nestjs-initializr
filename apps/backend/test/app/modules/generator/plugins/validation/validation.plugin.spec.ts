import "reflect-metadata";
import { STANDARD_SCHEMA_VALIDATORS } from "../../../../../../src/app/constants/validators.js";
import { generateProject } from "../../../../../helpers/generate-project.js";

const packageJson = { name: "app", nodeVersion: "24", description: "" } as const;
const EVERYTHING = {
	nestVersion: "12",
	packageJson,
	docker: true,
	extras: ["validation"],
	logger: "pino",
	modules: [
		"config",
		"swagger",
		"authentication",
		"mail",
		"webhooks",
		"outbox",
		"typeorm",
		"storage",
		"throttler",
		"i18n",
		"necord",
		"necord-lavalink"
	],
	moduleOptions: {
		typeorm: { database: "postgres", extensions: ["list-pagination"] },
		webhooks: { extensions: ["webhook-routes"] }
	}
} as const;

describe("ValidationPlugin", () => {
	it.each(STANDARD_SCHEMA_VALIDATORS)("leaves no class-validator in a project with %s", async (validator) => {
		const { errors, paths, packages, file } = await generateProject({ ...EVERYTHING, validator });

		expect(errors).toEqual([]);
		expect(paths.filter((path) => /class-(validator|transformer)/.test(file(path)))).toEqual([]);
		expect(packages).not.toContain("class-validator");
		expect(packages).toContain(validator);
		expect(file("src/modules/auth/auth.controller.ts")).toContain("@Body({ schema: SignUpDto }) body: SignUpDto");
		expect(file("src/bootstrap/validation.ts")).toContain("new StandardSchemaValidationPipe()");
		expect(file("src/config/define-config.ts")).toContain('"~standard"');
	});

	it("keeps class-validator when it is the choice", async () => {
		const { packages, file } = await generateProject({ ...EVERYTHING, validator: "class-validator" });

		expect(packages).toContain("class-validator");
		expect(file("src/modules/auth/dto/sign-up.dto.ts")).toContain("@IsEmail()");
	});
});
