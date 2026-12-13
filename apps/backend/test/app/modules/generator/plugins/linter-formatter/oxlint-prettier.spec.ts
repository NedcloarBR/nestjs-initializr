import "reflect-metadata";
import { LinterFormatterPlugin } from "../../../../../../src/app/modules/generator/plugins/linter-formatter/linter-formatter.plugin.js";
import { makeContext } from "../../../../../helpers/make-context.js";

describe("LinterFormatterPlugin oxlint + prettier", () => {
	it("activates for oxlint-prettier", () => {
		expect(new LinterFormatterPlugin().shouldActivate!(makeContext({ linterFormatter: "oxlint-prettier" }))).toBe(true);
	});

	it("generates the NestJS 12 starter setup: type-aware oxlint and prettier", async () => {
		const result = await new LinterFormatterPlugin().generate(makeContext({ linterFormatter: "oxlint-prettier" }));

		expect(result.files.map((f) => f.name).sort()).toEqual([".oxlintrc.json", ".prettierignore", ".prettierrc"]);
		const oxlintrc = JSON.parse(result.files.find((f) => f.name === ".oxlintrc.json")!.content);
		expect(oxlintrc.rules["typescript/no-floating-promises"]).toBe("error");
		expect(result.packages.map((p) => p.name).sort()).toEqual(["oxlint", "oxlint-tsgolint", "prettier"]);
		expect(result.packages.every((p) => p.dev)).toBe(true);
		expect(result.scripts).toContainEqual({ name: "lint", command: "oxlint --type-aware src/" });
	});
});
