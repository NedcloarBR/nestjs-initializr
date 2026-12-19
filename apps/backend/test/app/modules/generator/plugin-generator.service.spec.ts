import "reflect-metadata";
import { existsSync, type ReadStream } from "node:fs";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";
import type { GeneratedFile } from "../../../../src/app/common/index.js";
import { GENERATED_ROOT } from "../../../../src/app/constants/paths.js";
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

		const zip = await new PluginGeneratorService(executor).generate(makeContext().metadata);
		const content = await buffer(zip as ReadStream);

		for (const entry of ["src/main.ts", ".husky/pre-commit", "lavalink/plugins/.gitkeep", ".env", ".env.example"]) {
			expect(content.includes(entry), entry).toBe(true);
		}
		expect(content.includes("project.zip")).toBe(false);
	}, 30_000);

	it("leaves nothing on disk when writing the project fails", async () => {
		const files: GeneratedFile[] = [
			{ name: "main.ts", path: "src", content: "" },
			{ name: "invalid\0.ts", path: "src", content: "" }
		];
		let id = "";
		const executor = {
			execute: async (ctx: { id: string }) => {
				id = ctx.id;
				return { success: true, errors: [], files, packages: [], scripts: [] };
			}
		} as unknown as PluginExecutor;

		await expect(new PluginGeneratorService(executor).generate(makeContext().metadata)).rejects.toThrow();
		expect(id).not.toBe("");
		expect(existsSync(join(GENERATED_ROOT, id))).toBe(false);
	});
});
