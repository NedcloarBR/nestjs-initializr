import "reflect-metadata";
import { randomUUID } from "node:crypto";
import type { ReadStream } from "node:fs";
import { buffer } from "node:stream/consumers";
import type { GeneratedFile } from "../../../../src/app/common/index.js";
import type { PluginExecutor } from "../../../../src/app/modules/generator/core/index.js";
import { PluginGeneratorService } from "../../../../src/app/modules/generator/plugin-generator.service.js";
import { makeContext } from "../../../helpers/make-context.js";

describe("PluginGeneratorService", () => {
	it("zips every generated file, whatever folder it is in", async () => {
		const files: GeneratedFile[] = [
			{ name: "main.ts", path: "src", content: "export const main = 1;\n" },
			{ name: "pre-commit", path: ".husky", content: "npx lint-staged" },
			{ name: ".gitkeep", path: "lavalink/plugins", content: "" },
			{ name: ".env", path: "", content: "PORT=4404" }
		];
		const executor = {
			execute: async () => ({ success: true, errors: [], files, packages: [], scripts: [] })
		} as unknown as PluginExecutor;

		const zip = await new PluginGeneratorService(executor).generate(makeContext().metadata, randomUUID());
		const content = await buffer(zip as ReadStream);

		for (const entry of ["src/main.ts", ".husky/pre-commit", "lavalink/plugins/.gitkeep", ".env", ".env.example"]) {
			expect(content.includes(entry), entry).toBe(true);
		}
		expect(content.includes("project.zip")).toBe(false);
	});
});
