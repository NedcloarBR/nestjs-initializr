import { generateProject } from "../../../../../helpers/generate-project.js";

describe("storage module", () => {
	it("keeps the files on a private local disk behind signed URLs", async () => {
		const { errors, packages, file } = await generateProject({
			modules: ["storage", "config"],
			nestVersion: "12",
			docker: true
		});

		expect(errors).toEqual([]);
		expect(packages).toContain("@nestjs/storage");
		expect(file(".env")).toMatch(/^STORAGE_SIGNING_KEY=\S{32,}$/m);
		expect(file("src/config/storage.config.ts")).toContain("@MinLength(32)");
		expect(file("src/modules/files/files.controller.ts")).toContain("serveSignedUrl(this.disk");
		expect(file("src/modules/files/files.module.ts")).toContain("inject: [storageConfig.KEY]");
		expect(file("docker-compose.yml")).toContain("/storage");
	});

	it("is not offered on NestJS 11, which @nestjs/storage does not support", async () => {
		const { errors } = await generateProject({ modules: ["storage"], nestVersion: "11" });
		expect(errors.join()).toContain("storage");
	});
});
