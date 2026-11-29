import { necordConfigTemplate } from "@/app/modules/generator/plugins/necord/templates";
import { necordLavalinkConfigIntegration } from "@/app/modules/generator/plugins/necord-lavalink/templates";
import { necordLocalizationConfigIntegration } from "@/app/modules/generator/plugins/necord-localization/templates";
import { necordPaginationConfigIntegration } from "@/app/modules/generator/plugins/necord-pagination/templates";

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
