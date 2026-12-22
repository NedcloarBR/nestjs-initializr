import { isModuleSupported } from "./nest-versions";

describe("isModuleSupported", () => {
	const selection = { nestVersion: "12", mainType: "fastify", nodeVersion: "24" } as const;

	it("only offers opentelemetry on Node.js 22 and 24", () => {
		expect(isModuleSupported("opentelemetry", selection)).toBe(true);
		expect(isModuleSupported("opentelemetry", { ...selection, nodeVersion: "22" })).toBe(true);
		expect(isModuleSupported("opentelemetry", { ...selection, nodeVersion: "20" })).toBe(false);
	});

	it("keeps the NestJS major and platform rules", () => {
		expect(isModuleSupported("nestjs-prisma", selection)).toBe(false);
		expect(isModuleSupported("nestjs-prisma", { ...selection, nestVersion: "11" })).toBe(true);
		expect(isModuleSupported("graphql", { ...selection, mainType: "node" })).toBe(false);
	});
});
