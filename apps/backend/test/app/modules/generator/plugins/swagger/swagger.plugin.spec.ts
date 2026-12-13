import "reflect-metadata";
import type { MetadataDTO } from "../../../../../../src/app/modules/generator/dtos/metadata.dto.js";
import { configMainTemplate } from "../../../../../../src/app/modules/generator/plugins/config/templates/main.template.js";
import { mainTemplate } from "../../../../../../src/app/modules/generator/plugins/core/templates/main.template.js";
import { ScalarApiReferencePlugin } from "../../../../../../src/app/modules/generator/plugins/scalar-api-reference/scalar-api-reference.plugin.js";
import { SwaggerPlugin } from "../../../../../../src/app/modules/generator/plugins/swagger/swagger.plugin.js";
import { generateProject } from "../../../../../helpers/generate-project.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("SwaggerPlugin", () => {
	const generate = async (metadata: Partial<MetadataDTO>) => {
		const result = await new SwaggerPlugin().generate(makeContext({ modules: ["swagger"], ...metadata }));
		return {
			packages: result.packages.map((p) => p.name),
			setup: result.files.find((f) => f.name === "swagger.ts")!.content,
			updates: result.fileUpdates
		};
	};

	it("adds @fastify/static only on fastify", async () => {
		expect((await generate({ mainType: "fastify" })).packages).toEqual(["@nestjs/swagger", "@fastify/static"]);
		expect((await generate({ mainType: "express" })).packages).toEqual(["@nestjs/swagger"]);
	});

	it.each([
		["core", false, mainTemplate],
		["config", true, configMainTemplate]
	] as const)("finds its anchors in the %s main.ts", async (_name, withConfig, template) => {
		const { updates } = await generate({
			mainType: "express",
			modules: withConfig ? ["config", "swagger"] : ["swagger"]
		});

		for (const update of updates) {
			expect(template("express").content).toContain(update.searchPattern);
		}
	});

	it("serves Scalar only when scalar-api-reference is selected", async () => {
		expect((await generate({})).setup).not.toContain("apiReference");
		expect((await generate({ modules: ["swagger", "scalar-api-reference"] })).setup).toContain("docs/reference");
	});

	it("documents the language header only when i18n reads the language from it", async () => {
		const setupFor = async (resolvers: string[]) => {
			const moduleOptions = { i18n: { resolvers, fallbackLanguage: "pt-BR" } };
			return (await generateProject({ modules: ["swagger", "i18n"], moduleOptions })).file("src/lib/swagger.ts");
		};

		expect(await setupFor(["header"])).toContain('name: "x-lang"');
		expect(await setupFor(["header"])).toContain("pt-BR");
		expect(await setupFor(["query"])).not.toContain("x-lang");
	});

	it.each([
		["bearer", "addBearerAuth("],
		["basic", "addBasicAuth("],
		["api-key", "addApiKey("]
	])("documents the %s authentication scheme only when chosen", async (scheme, call) => {
		expect((await generate({ moduleOptions: { swagger: { auth: [scheme] } } })).setup).toContain(call);
		expect((await generate({})).setup).not.toContain(call);
	});
});

describe("ScalarApiReferencePlugin", () => {
	it.each([
		["20", /^~1\.0\./],
		["24", /^\^1\./]
	] as const)("installs a release that runs on Node.js %s", async (nodeVersion, expected) => {
		const ctx = makeContext({ modules: ["swagger", "scalar-api-reference"] });
		const metadata = { ...ctx.metadata, packageJson: { ...ctx.metadata.packageJson, nodeVersion } };

		const result = await new ScalarApiReferencePlugin().generate({ ...ctx, metadata });

		expect(result.packages).toEqual([
			{ name: "@scalar/nestjs-api-reference", version: expect.stringMatching(expected), dev: false }
		]);
	});
});
