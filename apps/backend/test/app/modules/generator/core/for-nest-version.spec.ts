import "reflect-metadata";
import { BasePlugin } from "../../../../../src/app/modules/generator/core/base-plugin.js";
import { makeContext } from "../../../../helpers/make-context.js";

class VariantPlugin extends BasePlugin {
	protected onGenerate(): void {
		this.createFile("variant.txt", "", this.forNestVersion({ "11": "legacy", "12": "current" }));
		this.addPkg("nestjs-i18n");
		this.addDevPkg("@types/node");
	}
}

describe("BasePlugin version variants", () => {
	const generate = (nestVersion: "11" | "12", nodeVersion: "20" | "22" | "24") =>
		new VariantPlugin().generate(makeContext({ nestVersion, packageJson: { name: "app", nodeVersion } }));

	it("picks the variant of the selected NestJS major", async () => {
		expect((await generate("11", "22")).files[0].content).toBe("legacy");
		expect((await generate("12", "22")).files[0].content).toBe("current");
	});

	it("resolves packages for the selected NestJS major and Node.js version", async () => {
		const node20 = await generate("12", "20");
		expect(node20.packages).toEqual([
			{ name: "nestjs-i18n", version: "~10.6.0", dev: false },
			{ name: "@types/node", version: "^20.19.0", dev: true }
		]);

		const node24 = await generate("12", "24");
		expect(node24.packages.find((p) => p.name === "@types/node")!.version).toBe("^24.0.0");
	});
});
