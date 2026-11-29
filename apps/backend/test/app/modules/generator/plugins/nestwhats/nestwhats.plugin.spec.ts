import "reflect-metadata";
import { NestWhatsPlugin } from "../../../../../../src/app/modules/generator/plugins/nestwhats/nestwhats.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("NestWhatsPlugin", () => {
	const generate = (nestVersion: "11" | "12") =>
		new NestWhatsPlugin().generate(makeContext({ modules: ["nestwhats"], nestVersion }));

	it("keeps NestWhats 1 with the built-in whatsapp-web.js client on NestJS 11", async () => {
		const result = await generate("11");

		expect(result.packages.map((p) => p.name)).toEqual(["nestwhats", "whatsapp-web.js"]);
		const module = result.files.find((f) => f.name === "nestwhats.module.ts")!.content;
		expect(module).toContain('prefix: "!"');
	});

	it("uses NestWhats 4 with the whatsapp-web.js platform adapter on NestJS 12", async () => {
		const result = await generate("12");

		expect(result.packages.map((p) => p.name)).toEqual([
			"nestwhats",
			"@nestwhats/platform-whatsapp-web.js",
			"whatsapp-web.js"
		]);
		expect(result.packages.find((p) => p.name === "nestwhats")!.version).toMatch(/^\^4\./);
		const module = result.files.find((f) => f.name === "nestwhats.module.ts")!.content;
		expect(module).toContain("new WhatsAppWebJsAdapterFactory({ authStrategy: new LocalAuth() })");
		const service = result.files.find((f) => f.name === "nestwhats.service.ts")!.content;
		expect(service).toContain('@On("messageUpsert")');
	});
});
