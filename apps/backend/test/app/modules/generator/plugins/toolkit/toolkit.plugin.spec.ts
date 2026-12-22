import "reflect-metadata";
import { ToolkitPlugin } from "../../../../../../src/app/modules/generator/plugins/toolkit/toolkit.plugin.js";
import { generateProject } from "../../../../../helpers/generate-project.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("ToolkitPlugin", () => {
	let plugin: ToolkitPlugin;

	beforeEach(() => {
		plugin = new ToolkitPlugin();
	});

	describe("shouldActivate()", () => {
		it("returns true when toolkit module is selected", () => {
			expect(plugin.shouldActivate!(makeContext({ modules: ["toolkit"] }))).toBe(true);
		});

		it("returns false when toolkit module is not selected", () => {
			expect(plugin.shouldActivate!(makeContext({ modules: [] }))).toBe(false);
		});
	});

	describe("generate()", () => {
		it("adds @nedcloarbr/nestjs-toolkit as production dependency", async () => {
			const ctx = makeContext({ modules: ["toolkit"] });
			const result = await plugin.generate(ctx);

			const pkg = result.packages.find((p) => p.name === "@nedcloarbr/nestjs-toolkit");
			expect(pkg).toBeDefined();
			expect(pkg?.dev).toBe(false);
		});

		it("registers the helpers before the app is created", async () => {
			const { file } = await generateProject({ modules: ["toolkit"], nestVersion: "12" });
			const main = file("src/main.ts");

			expect(main).toContain("await registerHelpers({ verbose: true });");
			expect(main.indexOf("registerHelpers({")).toBeLessThan(main.indexOf("NestFactory.create"));
		});

		it("generates no files directly", async () => {
			const ctx = makeContext({ modules: ["toolkit"] });
			const result = await plugin.generate(ctx);

			expect(result.files).toHaveLength(0);
		});

		it("generates no scripts", async () => {
			const ctx = makeContext({ modules: ["toolkit"] });
			const result = await plugin.generate(ctx);

			expect(result.scripts).toHaveLength(0);
		});
	});
});
