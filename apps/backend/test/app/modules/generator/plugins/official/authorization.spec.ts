import { generateProject } from "../../../../../helpers/generate-project.js";

describe("authorization extension", () => {
	it("registers the policies after authentication and gives users roles", async () => {
		const { errors, packages, file } = await generateProject({
			// The service adds the modules that options turn on; the executor gets them already resolved
			modules: ["authentication", "authorization"],
			moduleOptions: { authentication: { extensions: ["authorization"] } },
			nestVersion: "12"
		});

		expect(errors).toEqual([]);
		expect(packages).toContain("@nestjs/authorization");
		const authModule = file("src/modules/auth/auth.module.ts");
		expect(authModule.indexOf("AuthorizationModule.forRoot()")).toBeGreaterThan(
			authModule.indexOf("AuthenticationModule.forRoot(")
		);
		expect(file("src/modules/auth/user.entity.ts")).toContain("public roles!: Role[]");
		expect(file("src/modules/auth/auth.controller.ts").match(/@Can\.Anyone\(\)/g)).toHaveLength(2);
		expect(file(".env")).toContain("ADMIN_EMAILS=");
	});

	it("keeps users without roles when only authentication is chosen", async () => {
		const { packages, file } = await generateProject({ modules: ["authentication"], nestVersion: "12" });

		expect(packages).not.toContain("@nestjs/authorization");
		expect(file("src/modules/auth/user.entity.ts")).not.toContain("roles");
		expect(file("src/modules/auth/auth.module.ts")).not.toContain("AuthorizationModule");
	});
});
