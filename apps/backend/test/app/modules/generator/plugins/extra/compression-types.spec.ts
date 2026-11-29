import "reflect-metadata";
import { ExtraPlugin } from "../../../../../../src/app/modules/generator/plugins/extra/extra.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("ExtraPlugin compression", () => {
	it.each(["express", "node"] as const)("adds compression with its types for the %s platform", async (mainType) => {
		const result = await new ExtraPlugin().generate(
			makeContext({ extras: ["compression"], mainType, nestVersion: "12" })
		);

		expect(result.packages).toContainEqual(expect.objectContaining({ name: "compression", dev: false }));
		expect(result.packages).toContainEqual(expect.objectContaining({ name: "@types/compression", dev: true }));
	});

	it("uses the typed @fastify/compress plugin on fastify", async () => {
		const result = await new ExtraPlugin().generate(makeContext({ extras: ["compression"], mainType: "fastify" }));

		expect(result.packages.map((p) => p.name)).toEqual(["@fastify/compress"]);
	});
});
