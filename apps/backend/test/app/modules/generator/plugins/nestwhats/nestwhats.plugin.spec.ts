import "reflect-metadata";
import { randomSecret } from "../../../../../../src/app/modules/generator/core/env-secrets.js";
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

	const generateWith = async (extensions: string[], docker = false) => {
		const moduleOptions = { nestwhats: { platforms: ["whatsapp-web.js", "baileys"], extensions } };
		const result = await new NestWhatsPlugin().generate(
			makeContext({ modules: ["nestwhats"], nestVersion: "12", moduleOptions, docker })
		);
		const file = (name: string) => result.files.find((f) => f.name === name)?.content;
		const updates = (name: string) =>
			result.fileUpdates
				.filter((update) => update.fileName === name)
				.map((update) => update.content)
				.join("\n");
		return { packages: result.packages.map((p) => p.name), file, updates };
	};

	it("never generates the dashboard without a password", async () => {
		const { packages, file, updates } = await generateWith(["dashboard"]);

		expect(packages).toContain("@nestwhats/dashboard");
		expect(file("nestwhats.module.ts")).toContain("NestWhatsDashboardModule.forRoot(nestWhatsConfig.dashboard)");
		expect(file("nestwhats.config.ts")).toContain('requireEnv("NESTWHATS_DASHBOARD_PASSWORD")');
		expect(updates(".env")).toContain(`NESTWHATS_DASHBOARD_PASSWORD=${randomSecret("nestwhats-dashboard")}`);
	});

	it("binds the webhook in code, or from the dashboard when it is selected", async () => {
		const alone = await generateWith(["webhook"]);
		expect(alone.file("nestwhats.webhook.ts")).toContain('["wwebjs","baileys"]');
		expect(alone.file("nestwhats.config.ts")).not.toContain("dashboard");

		const both = await generateWith(["dashboard", "webhook"]);
		expect(both.file("nestwhats.webhook.ts")).not.toContain("OnApplicationBootstrap");
		expect(both.file("nestwhats.module.ts")).toContain("webhook: true");
	});

	it("registers the locale module and its command", async () => {
		const { file } = await generateWith(["locale"]);

		expect(file("nestwhats.module.ts")).toContain("providers: [NestWhatsService, NestWhatsCommand]");
		expect(file("nestwhats.command.ts")).toContain("CurrentTranslate");
		expect(file("nestwhats.config.ts")).toBeUndefined();
	});

	it("keeps WhatsApp sessions out of git and of the Docker image", async () => {
		const { updates } = await generateWith(["dashboard"], true);

		for (const name of [".gitignore", ".dockerignore"]) {
			expect(updates(name)).toContain(".wwebjs_auth");
			expect(updates(name)).toContain(".baileys_auth");
		}
		expect(updates("docker-compose.yml")).toContain("127.0.0.1:4000:4000");
	});

	it("declares one client per platform when both are selected", async () => {
		const { packages, module } = await generate(["whatsapp-web.js", "baileys"]);

		expect(packages).toHaveLength(5);
		expect(module).toContain('new NestWhatsClientConfig(WhatsAppWebJsAdapterFactory, { name: "wwebjs" })');
		expect(module).toContain('new NestWhatsClientConfig(BaileysAdapterFactory, { name: "baileys" })');
	});
});
