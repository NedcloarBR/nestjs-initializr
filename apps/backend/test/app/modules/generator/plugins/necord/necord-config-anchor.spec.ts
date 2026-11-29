import { necordConfigTemplate } from "../../../../../../src/app/modules/generator/plugins/necord/templates/index.js";
import { necordLavalinkConfigIntegration } from "../../../../../../src/app/modules/generator/plugins/necord-lavalink/templates/index.js";
import { necordLocalizationConfigIntegration } from "../../../../../../src/app/modules/generator/plugins/necord-localization/templates/index.js";
import { necordPaginationConfigIntegration } from "../../../../../../src/app/modules/generator/plugins/necord-pagination/templates/index.js";

describe("necord.config.ts integrations", () => {
	it.each([
		["localization", necordLocalizationConfigIntegration],
		["pagination", necordPaginationConfigIntegration],
		["lavalink", necordLavalinkConfigIntegration]
	])("%s import and config method anchors exist in necord.config.ts", (_name, integration) => {
		expect(necordConfigTemplate.content).toContain(integration.importString.replacer);
		expect(necordConfigTemplate.content).toContain(integration.configFunction.replacer);
	});

	it("localization imports everything its config method uses", () => {
		const { content } = necordLocalizationConfigIntegration.importString;

		for (const name of [
			"path",
			"JSONLocaleLoader",
			"GuildResolver",
			"NecordLocalizationOptions",
			"NestedLocalizationAdapter"
		]) {
			expect(content).toContain(name);
		}
	});
});
