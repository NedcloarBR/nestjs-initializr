import "reflect-metadata";
import { NestWhatsPlugin } from "../../../../../../src/app/modules/generator/plugins/nestwhats/nestwhats.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("NestWhatsPlugin", () => {
	const generate = async (platforms?: string[], nestVersion: "11" | "12" = "12") => {
		const moduleOptions = platforms && { nestwhats: { platforms } };
		const result = await new NestWhatsPlugin().generate(
			makeContext({ modules: ["nestwhats"], nestVersion, moduleOptions })
		);
		return {
			packages: result.packages,
			module: result.files.find((f) => f.name === "nestwhats.module.ts")!.content
		};
	};

	it.each([
		"11",
		"12"
	] as const)("uses NestWhats 4 with whatsapp-web.js by default on NestJS %s", async (nestVersion) => {
		const { packages, module } = await generate(undefined, nestVersion);

		expect(packages.map((p) => p.name)).toEqual([
			"nestwhats",
			"@nestwhats/platform-whatsapp-web.js",
			"whatsapp-web.js"
		]);
		expect(packages[0].version).toMatch(/^\^4\./);
		expect(module).toContain("adapter: new WhatsAppWebJsAdapterFactory({ authStrategy: new wwebjs.LocalAuth() })");
		expect(module).not.toContain("reconnect");
	});

	it("installs only Baileys and turns reconnect on when it is the only platform", async () => {
		const { packages, module } = await generate(["baileys"]);

		expect(packages.map((p) => p.name)).toEqual(["nestwhats", "@nestwhats/platform-baileys", "baileys"]);
		expect(module).toContain("adapter: new BaileysAdapterFactory(");
		expect(module).toContain("reconnect: {}");
		expect(module).not.toContain("whatsapp-web.js");
	});

	it("declares one client per platform when both are selected", async () => {
		const { packages, module } = await generate(["whatsapp-web.js", "baileys"]);

		expect(packages).toHaveLength(5);
		expect(module).toContain('new NestWhatsClientConfig(WhatsAppWebJsAdapterFactory, { name: "wwebjs" })');
		expect(module).toContain('new NestWhatsClientConfig(BaileysAdapterFactory, { name: "baileys" })');
	});
});
