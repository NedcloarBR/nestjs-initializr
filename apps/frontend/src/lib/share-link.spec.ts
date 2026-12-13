import type { ConfigStructure } from "@/types/config";
import { createShareLink, readShareLink } from "./share-link";

const config: ConfigStructure = {
	packageJson: { name: "@org/app", description: "Ação, 日本 & <tags> ~~~???", nodeVersion: "22" },
	mainType: "fastify",
	nestVersion: "12",
	moduleFormat: "esm",
	packageManager: "pnpm",
	modules: ["prisma-standalone"],
	moduleOptions: { "prisma-standalone": { database: "sqlite" } },
	extras: ["cors"],
	linterFormatter: "biome",
	docker: false,
	testRunner: "vitest",
	extraPackages: []
};

describe("share link", () => {
	it("brings back the same config, keeping the content out of the path and query", () => {
		const url = new URL(createShareLink(config, "https://example.com/pt-BR?a=1#config=old"));

		expect(`${url.pathname}${url.search}`).toBe("/pt-BR?a=1");
		expect(url.hash).toMatch(/^#config=[\w-]+$/);
		expect(readShareLink(url.hash)).toEqual(config);
	});

	it("ignores other fragments and throws on broken content", () => {
		expect(readShareLink("#modules")).toBeUndefined();
		expect(() => readShareLink("#config=%%%")).toThrow();
	});
});
