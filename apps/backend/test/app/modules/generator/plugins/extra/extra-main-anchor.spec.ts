import { configMainTemplate } from "@/app/modules/generator/plugins/config/templates/main.template";
import { mainTemplate } from "@/app/modules/generator/plugins/core/templates/main.template";
import {
	compressionTemplates,
	corsTemplates,
	helmetTemplates,
	validationTemplates
} from "@/app/modules/generator/plugins/extra/templates/extra.templates";

describe("extras main.ts anchors", () => {
	const updates = (withConfig: boolean) => ({
		cors: corsTemplates(withConfig).mainUpdate,
		helmet: helmetTemplates("express", withConfig).mainUpdate,
		compression: compressionTemplates("express", withConfig).mainUpdate,
		validation: validationTemplates(withConfig).mainUpdate
	});

	it.each(Object.entries(updates(false)))("%s finds its anchor in the core main.ts", (_name, update) => {
		expect(mainTemplate("express").content).toContain(update.replacer);
	});

	it.each(Object.entries(updates(true)))("%s finds its anchor in the config main.ts", (_name, update) => {
		expect(configMainTemplate("express").content).toContain(update.replacer);
	});

	it("keeps the port line and appends the statement after it", () => {
		const update = corsTemplates(false).mainUpdate;

		const result = mainTemplate("fastify").content.replace(update.replacer, update.content);

		expect(result).toContain('const port = 4404;\n  app.enableCors({ origin: "*" });');
	});
});
