import type { GeneratorContext } from "../../../../../src/app/common/interfaces/index.js";
import { validateCompatibility } from "../../../../../src/app/modules/generator/core/compatibility.js";
import { makeContext } from "../../../../helpers/make-context.js";

type Metadata = GeneratorContext["metadata"];

function metadata(overrides: Partial<Metadata>, nodeVersion: Metadata["packageJson"]["nodeVersion"] = "22"): Metadata {
	return makeContext({ packageJson: { name: "app", nodeVersion }, ...overrides }).metadata;
}

describe("validateCompatibility()", () => {
	it("accepts the legacy payload without nestVersion/moduleFormat", () => {
		expect(validateCompatibility(metadata({}))).toEqual([]);
	});

	it("accepts NestJS 12 with ESM and Vitest", () => {
		expect(validateCompatibility(metadata({ nestVersion: "12", moduleFormat: "esm", testRunner: "vitest" }))).toEqual(
			[]
		);
	});

	it("rejects ESM on NestJS 11", () => {
		expect(validateCompatibility(metadata({ nestVersion: "11", moduleFormat: "esm" }))).toContain(
			"ESM output requires NestJS 12"
		);
	});

	it("rejects Jest with ESM on NestJS 12", () => {
		const errors = validateCompatibility(
			metadata({ nestVersion: "12", moduleFormat: "esm", testRunner: "jest" }, "24")
		);

		expect(errors).toContain("Jest is not supported with ESM output, use Vitest instead");
	});

	it("rejects Jest on NestJS 12 with Node.js below 24", () => {
		const errors = validateCompatibility(metadata({ nestVersion: "12", testRunner: "jest" }, "22"));

		expect(errors).toContain("Jest with NestJS 12 requires Node.js 24+, use Vitest instead");
	});

	it("accepts Jest on NestJS 12 CommonJS with Node.js 24", () => {
		expect(validateCompatibility(metadata({ nestVersion: "12", testRunner: "jest" }, "24"))).toEqual([]);
	});

	it("rejects the node platform on NestJS 11", () => {
		expect(validateCompatibility(metadata({ nestVersion: "11", mainType: "node" }))).toContain(
			'The "node" platform requires NestJS 12'
		);
	});

	it("accepts the node platform on NestJS 12", () => {
		expect(validateCompatibility(metadata({ nestVersion: "12", mainType: "node" }))).toEqual([]);
	});

	it("rejects GraphQL on the node platform", () => {
		const errors = validateCompatibility(metadata({ nestVersion: "12", mainType: "node", modules: ["graphql"] }));

		expect(errors.some((e) => e.includes("GraphQL"))).toBe(true);
	});

	it("rejects pino on Node.js 20, which no release of nestjs-pino for NestJS 12 supports", () => {
		expect(validateCompatibility(metadata({ logger: "pino" }, "20"))).toHaveLength(1);
		expect(validateCompatibility(metadata({ logger: "pino" }))).toEqual([]);
		expect(validateCompatibility(metadata({ logger: "winston" }, "20"))).toEqual([]);
	});

	it("accepts Standard Schema validators only on NestJS 12", () => {
		expect(validateCompatibility(metadata({ nestVersion: "11", validator: "zod" }))).toEqual([
			"The zod validator requires NestJS 12, use class-validator"
		]);
		expect(validateCompatibility(metadata({ nestVersion: "12", validator: "arktype" }))).toEqual([]);
		expect(validateCompatibility(metadata({ nestVersion: "11", validator: "class-validator" }))).toEqual([]);
	});
});
