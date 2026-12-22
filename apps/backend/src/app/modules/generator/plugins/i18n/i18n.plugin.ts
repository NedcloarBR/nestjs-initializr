import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { APP_MODULE_DIR } from "../../core/project-layout.js";
import {
	I18N_HEADER_LANGUAGE_STATE,
	I18N_LANGUAGES,
	I18N_RESOLVERS,
	type I18nLanguage,
	type I18nLibrary,
	type I18nResolver,
	i18nConfigNamespace,
	i18nFileUpdates,
	i18nOptionsTemplate,
	i18nRegistration,
	translationTemplate
} from "./templates/index.js";

/**
 * i18n Plugin - Generates nestjs-i18n module with translation support
 *
 * This plugin creates:
 * - src/config/i18n.options.ts, registered in AppModule as I18nModule.forRoot(Async)(i18nOptions)
 * - src/assets/i18n/<language>/service.json (example translations)
 * - Updates nest-cli.json with i18n assets
 * - Updates app.service.ts to use I18nService
 *
 * When config module is enabled:
 * - src/config/i18n.config.ts (validated I18N_FALLBACK_LANGUAGE)
 * - Updates .env with I18N_FALLBACK_LANGUAGE
 */
@Plugin({
	name: "i18n",
	displayName: "i18n",
	description: "Internationalization with @nestjs/i18n on NestJS 12 and nestjs-i18n on NestJS 11",
	priority: 400,
	options: {
		languages: { multiple: true, values: I18N_LANGUAGES, default: ["en-US"] },
		fallbackLanguage: { values: I18N_LANGUAGES, default: "en-US" },
		resolvers: { multiple: true, values: I18N_RESOLVERS, default: I18N_RESOLVERS }
	}
})
export class I18nPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("i18n") ?? false;
	}

	protected onGenerate(): void {
		const fallbackLanguage = this.getOption<I18nLanguage>("fallbackLanguage");
		const resolvers = this.getOption<I18nResolver[]>("resolvers");
		const languages = new Set([fallbackLanguage, ...this.getOption<I18nLanguage[]>("languages")]);
		if (resolvers.includes("header")) this.setState(I18N_HEADER_LANGUAGE_STATE, fallbackLanguage);

		const library = this.forNestVersion<I18nLibrary>({ "11": "nestjs-i18n", "12": "@nestjs/i18n" });
		const fileUpdates = i18nFileUpdates(library);
		const optionsTemplate = i18nOptionsTemplate({
			library,
			languages: [...languages],
			withConfigModule: this.withConfig,
			fallbackLanguage,
			resolvers
		});
		this.createFile(optionsTemplate.name, optionsTemplate.path, optionsTemplate.content);

		for (const language of languages) {
			const translation = translationTemplate(language);
			this.createFile(translation.name, translation.path, translation.content);
		}
		this.useAssets();

		this.replaceInFile(
			APP_MODULE_DIR,
			"app.service.ts",
			fileUpdates.appServiceImport.replacer,
			fileUpdates.appServiceImport.content
		);
		this.replaceInFile(
			APP_MODULE_DIR,
			"app.service.ts",
			fileUpdates.appServiceConstructor.replacer,
			fileUpdates.appServiceConstructor.content
		);
		this.replaceInFile(
			APP_MODULE_DIR,
			"app.service.ts",
			fileUpdates.appServiceMethod.replacer,
			fileUpdates.appServiceMethod.content
		);

		if (this.withConfig) {
			this.addConfigNamespace(i18nConfigNamespace([...languages], fallbackLanguage));
			this.appendToFile("", ".env", `\nI18N_FALLBACK_LANGUAGE=${fallbackLanguage}`);
		}

		this.addPkg(library);

		this.setConstants({
			import: "I18nModule",
			package: library,
			importArray: i18nRegistration(this.withConfig),
			uses: [{ name: "i18nOptions", from: "src/config/i18n.options" }]
		});
	}
}
