import "reflect-metadata";
import { NEST_CLI_ASSETS_STATE } from "../../../../../../src/app/modules/generator/core/base-plugin.js";
import { CorePlugin } from "../../../../../../src/app/modules/generator/plugins/core/core.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("CorePlugin nest-cli assets", () => {
	async function generate(assets?: string[]) {
		const plugin = new CorePlugin();
		const ctx = makeContext();
		const result = await plugin.generate(ctx);
		for (const file of result.files) ctx.files.set(`${file.path}/${file.name}`, file);
		if (assets) ctx.state.set(NEST_CLI_ASSETS_STATE, assets);
		await plugin.afterGenerate(ctx);
		return JSON.parse(ctx.files.get("/nest-cli.json")!.content);
	}

	it("writes every registered asset glob into compilerOptions.assets", async () => {
		const nestCli = await generate(["modules/i18n/locales/**/*", "modules/necord/locales/**/*"]);

		expect(nestCli.compilerOptions).toEqual({
			deleteOutDir: true,
			assets: [
				{ include: "modules/i18n/locales/**/*", watchAssets: true },
				{ include: "modules/necord/locales/**/*", watchAssets: true }
			]
		});
	});

	it("leaves nest-cli.json untouched when no plugin registered assets", async () => {
		const nestCli = await generate();

		expect(nestCli.compilerOptions).toEqual({ deleteOutDir: true });
	});
});
