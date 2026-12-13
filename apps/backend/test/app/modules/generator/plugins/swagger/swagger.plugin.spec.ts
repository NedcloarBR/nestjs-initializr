import "reflect-metadata";
import type { MetadataDTO } from "../../../../../../src/app/modules/generator/dtos/metadata.dto.js";
import { ScalarApiReferencePlugin } from "../../../../../../src/app/modules/generator/plugins/scalar-api-reference/scalar-api-reference.plugin.js";
import { generateProject } from "../../../../../helpers/generate-project.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("SwaggerPlugin", () => {
	const generate = async ({ modules = ["swagger"], ...metadata }: Partial<MetadataDTO>) => {
		const { packages, file } = await generateProject({ modules, ...metadata });
		return {
			packages,
			setup: file("src/bootstrap/swagger.ts"),
			main: file("src/main.ts")
		};
	};

	it("adds @fastify/static only on fastify", async () => {
		expect((await generate({ mainType: "fastify" })).packages).toEqual(
			expect.arrayContaining(["@nestjs/swagger", "@fastify/static"])
		);
		expect((await generate({ mainType: "express" })).packages).not.toContain("@fastify/static");
	});

	it.each([
		["without", ["swagger"]],
		["with", ["config", "swagger"]]
	])("sets up the documents from src/bootstrap %s the config module", async (_name, modules) => {
		const { setup, main } = await generate({ mainType: "express", modules });

		expect(setup).toContain("export function setupSwagger(");
		expect(main).toContain("setupSwagger(app, globalPrefix, port);");
	});

	it("serves Scalar only when scalar-api-reference is selected", async () => {
		expect((await generate({})).setup).not.toContain("apiReference");
		expect((await generate({ modules: ["swagger", "scalar-api-reference"] })).setup).toContain("docs/reference");
	});

	it("documents the language header only when i18n reads the language from it", async () => {
		const setupFor = async (resolvers: string[]) => {
			const moduleOptions = { i18n: { resolvers, fallbackLanguage: "pt-BR" } };
			return (await generateProject({ modules: ["swagger", "i18n"], moduleOptions })).file("src/bootstrap/swagger.ts");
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
