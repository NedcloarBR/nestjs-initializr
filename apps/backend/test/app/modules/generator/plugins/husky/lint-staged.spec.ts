import { huskyConfigTemplates } from "../../../../../../src/app/modules/generator/plugins/husky/templates/husky.templates.js";

describe("lint-staged config", () => {
	it("runs type-aware oxlint and prettier for oxlint-prettier", () => {
		const config = JSON.parse(huskyConfigTemplates("oxlint-prettier").lintStaged.content);

		expect(config["*.{js,ts,jsx,tsx}"]).toEqual(["oxlint --type-aware --fix", "prettier --write"]);
	});

	it("uses a single Biome 2 check for biome", () => {
		const config = JSON.parse(huskyConfigTemplates("biome").lintStaged.content);

		expect(Object.values(config)).toEqual([
			["biome check --write --no-errors-on-unmatched --files-ignore-unknown=true"]
		]);
	});
});
