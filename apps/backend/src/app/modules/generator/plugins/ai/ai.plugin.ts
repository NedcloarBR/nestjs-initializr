import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import {
	AI_DIR,
	AI_EXTENSIONS,
	AI_PROVIDERS,
	AI_USAGE,
	type AiExtension,
	type AiProvider,
	aiConfigNamespace,
	aiFiles,
	aiProviders,
	COMPATIBLE_DEFAULTS
} from "./templates/index.js";

/**
 * AI Plugin - @nestjs/ai: language models by name, with timeouts, retries, budgets and fallback between providers
 */
@Plugin({
	name: "ai",
	displayName: "AI",
	description: "Language models with retries, budgets and fallback between providers, with @nestjs/ai",
	priority: 340,
	nestVersions: ["12"],
	// What the AI SDK 7 supports
	nodeVersions: ["22", "24"],
	options: {
		aiProviders: { multiple: true, values: AI_PROVIDERS, default: ["anthropic"] },
		extensions: { multiple: true, optional: true, values: AI_EXTENSIONS, default: ["usage-log"] }
	}
})
export class AiPlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("ai") ?? false;
	}

	protected onGenerate(): void {
		const chosen = this.getOption<AiProvider[]>("aiProviders");
		// The order of the list, whatever the order they were clicked in: the first one answers
		const providers = AI_PROVIDERS.filter((provider) => chosen.includes(provider));
		const extensions = this.getOption<AiExtension[]>("extensions");

		this.addPkg("@nestjs/ai");
		this.addPkg("@nestjs/resilience");
		this.addPkg("ai");
		this.addPkg("zod");
		for (const provider of providers) this.addPkg(aiProviders[provider].package);
		this.writeEnvironment(providers);

		const files = [...aiFiles({ providers, usageLog: extensions.includes("usage-log"), withConfig: this.withConfig })];
		for (const file of files) this.createFile(file.name, file.path, file.content);

		this.addUsage(AI_USAGE);
		this.setConstants([{ import: "AppAiModule", from: `${AI_DIR}/ai.module` }]);
	}

	private writeEnvironment(providers: AiProvider[]): void {
		const keys = providers.map((provider) => `${aiProviders[provider].apiKey.env}=`);
		this.appendEnv(keys, "API keys of the model providers");
		if (providers.includes("openai-compatible")) {
			this.appendEnv(
				[`AI_COMPATIBLE_BASE_URL=${COMPATIBLE_DEFAULTS.baseUrl}`, `AI_COMPATIBLE_MODEL=${COMPATIBLE_DEFAULTS.model}`],
				"Server with the OpenAI API: Ollama, vLLM, Groq, OpenRouter... From a container, this machine is host.docker.internal"
			);
		}
		if (this.withConfig) this.addConfigNamespace(aiConfigNamespace(providers));
	}
}
