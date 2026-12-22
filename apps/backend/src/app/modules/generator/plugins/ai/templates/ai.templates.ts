import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";

export const AI_DIR = "src/modules/ai";

export const AI_PROVIDERS = ["anthropic", "openai", "google", "openai-compatible"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_EXTENSIONS = ["usage-log"] as const;
export type AiExtension = (typeof AI_EXTENSIONS)[number];

interface ProviderDefinition {
	package: "@ai-sdk/anthropic" | "@ai-sdk/openai" | "@ai-sdk/google" | "@ai-sdk/openai-compatible";
	create: string;
	/** Name of the created provider in the module */
	variable: string;
	apiKey: { env: string; config: string };
	/** The capable model and the cheap one; null reads the model from the environment */
	models: { default: string; fast: string } | null;
}

export const aiProviders: Record<AiProvider, ProviderDefinition> = {
	anthropic: {
		package: "@ai-sdk/anthropic",
		create: "createAnthropic",
		variable: "anthropic",
		apiKey: { env: "ANTHROPIC_API_KEY", config: "anthropicApiKey" },
		models: { default: "claude-opus-5-5", fast: "claude-haiku-5-5" }
	},
	openai: {
		package: "@ai-sdk/openai",
		create: "createOpenAI",
		variable: "openai",
		apiKey: { env: "OPENAI_API_KEY", config: "openaiApiKey" },
		models: { default: "gpt-6.3-astra", fast: "gpt-6-luna" }
	},
	google: {
		package: "@ai-sdk/google",
		create: "createGoogle",
		variable: "google",
		apiKey: { env: "GOOGLE_GENERATIVE_AI_API_KEY", config: "googleApiKey" },
		models: { default: "gemini-pro-latest", fast: "gemini-flash-latest" }
	},
	"openai-compatible": {
		package: "@ai-sdk/openai-compatible",
		create: "createOpenAICompatible",
		variable: "compatible",
		apiKey: { env: "AI_COMPATIBLE_API_KEY", config: "compatibleApiKey" },
		models: null
	}
};

/** Ollama on this machine: the simplest server with the OpenAI API */
export const COMPATIBLE_DEFAULTS = { baseUrl: "http://localhost:11434/v1", model: "llama3.2" };

export interface AiSettings {
	providers: readonly AiProvider[];
	usageLog: boolean;
	withConfig: boolean;
}

export function aiConfigNamespace(providers: readonly AiProvider[]): ConfigNamespace {
	const compatible = providers.includes("openai-compatible");
	const optional = (variable: string) => `
  @IsOptional()
  @IsString()
  public ${variable}?: string;
`;
	const keys = providers.map((provider) => aiProviders[provider].apiKey);
	return {
		name: "ai",
		validators: ["IsOptional", "IsString", ...when(compatible, "IsUrl")],
		environment: [
			...keys.map(({ env }) => optional(env)),
			...when(
				compatible,
				`
  @IsUrl({ require_tld: false })
  public AI_COMPATIBLE_BASE_URL!: string;
`,
				`
  @IsString()
  public AI_COMPATIBLE_MODEL!: string;
`
			)
		].join(""),
		config: [
			...keys.map(({ env, config }) => `  ${config}: env.${env}`),
			...when(
				compatible,
				"  compatibleBaseUrl: env.AI_COMPATIBLE_BASE_URL",
				"  compatibleModel: env.AI_COMPATIBLE_MODEL"
			)
		].join(",\n")
	};
}

/** Names of the models in the enum: the first provider answers as DEFAULT and FAST, the others stand in for it */
const backupName = (provider: AiProvider) => provider.replace("-", "_").toUpperCase();

function constantsTemplate({ providers, withConfig }: AiSettings): GeneratedFile {
	const [, ...backups] = providers;
	const ids = providers.flatMap((provider, index) => {
		const { models } = aiProviders[provider];
		return models
			? [`  ${backupName(provider)}: { CAPABLE: "${models.default}"${index === 0 ? `, FAST: "${models.fast}"` : ""} }`]
			: [];
	});
	return {
		name: "ai.constants.ts",
		path: AI_DIR,
		content: [
			`/** Calls name one of these models: changing the provider behind a name does not touch who calls it */
export enum AiModel {
${[
	"  /** Reasoning and conversations */",
	'  DEFAULT = "default",',
	"  /** Short and frequent jobs, such as classifying a text */",
	`  FAST = "fast"${backups.length > 0 ? "," : ""}`,
	...when(backups.length > 0, "  /** Tried when the models above fail */"),
	backups.map((provider) => `  ${backupName(provider)} = "${provider}"`).join(",\n")
]
	.filter(Boolean)
	.join("\n")}
}`,
			...when(
				ids.length > 0,
				`/** Providers retire models: check their lists when you update */
export const AI_MODEL_IDS = {
${ids.join(",\n")}
} as const;`
			),
			`/** Limits of every call; a call can set its own */
export const AI_LIMITS = {
  TIMEOUT: "60s",
  ATTEMPTS: 3,
  MAX_OUTPUT_TOKENS: 4_000,
  /** Model calls one request makes while the model keeps asking for tools */
  MAX_STEPS: 5,
  /** Tokens one request spends, all its model calls included */
  MAX_TOKENS: 50_000
} as const;`,
			...when(
				providers.includes("openai-compatible") && !withConfig,
				`/** Used when the AI_COMPATIBLE_ variables are not set: Ollama on this machine */
export const AI_COMPATIBLE_DEFAULTS = {
  BASE_URL: "${COMPATIBLE_DEFAULTS.baseUrl}",
  MODEL: "${COMPATIBLE_DEFAULTS.model}"
} as const;`
			)
		].join("\n\n")
	};
}

function providerDeclaration(provider: AiProvider, withConfig: boolean): string {
	const { create, variable, apiKey } = aiProviders[provider];
	if (provider !== "openai-compatible") {
		// Without options the packages read the same variables by themselves
		return `const ${variable} = ${create}(${withConfig ? `{ apiKey: config.${apiKey.config} }` : ""});`;
	}
	return `const ${variable} = ${create}({
          name: "compatible",
          baseURL: ${withConfig ? "config.compatibleBaseUrl" : "process.env.AI_COMPATIBLE_BASE_URL ?? AI_COMPATIBLE_DEFAULTS.BASE_URL"},
          apiKey: ${withConfig ? "config.compatibleApiKey" : "process.env.AI_COMPATIBLE_API_KEY"},
          supportsStructuredOutputs: true,
          includeUsage: true
        });`;
}

function modelExpression(provider: AiProvider, kind: "CAPABLE" | "FAST", withConfig: boolean): string {
	const { variable, models } = aiProviders[provider];
	if (models) return `${variable}(AI_MODEL_IDS.${backupName(provider)}.${kind})`;
	return `${variable}(${withConfig ? "config.compatibleModel" : "process.env.AI_COMPATIBLE_MODEL ?? AI_COMPATIBLE_DEFAULTS.MODEL"})`;
}

function moduleTemplate({ providers, usageLog, withConfig }: AiSettings): GeneratedFile {
	const [main, ...backups] = providers as [AiProvider, ...AiProvider[]];
	const compatible = providers.includes("openai-compatible");
	const names = backups.map((provider) => `AiModel.${backupName(provider)}`);
	const constants = [
		...when(compatible && !withConfig, "AI_COMPATIBLE_DEFAULTS"),
		"AI_LIMITS",
		...when(
			providers.some((provider) => aiProviders[provider].models),
			"AI_MODEL_IDS"
		),
		"AiModel"
	];
	const definition = (kind: "CAPABLE" | "FAST", fallback: string[]) => {
		const model = modelExpression(main, kind, withConfig);
		return fallback.length > 0 ? `{ model: ${model}, fallback: [${fallback.join(", ")}] }` : model;
	};
	const models = [
		`[AiModel.DEFAULT]: ${definition("CAPABLE", names)}`,
		`[AiModel.FAST]: ${definition("FAST", [...when(main !== "openai-compatible", "AiModel.DEFAULT"), ...names])}`,
		...backups.map(
			(provider) => `[AiModel.${backupName(provider)}]: ${modelExpression(provider, "CAPABLE", withConfig)}`
		)
	];
	const imports = [
		...[...providers]
			.sort()
			.map((provider) => `import { ${aiProviders[provider].create} } from "${aiProviders[provider].package}";`),
		'import { AiModule } from "@nestjs/ai";',
		'import { Module } from "@nestjs/common";',
		...when(withConfig, 'import { type AiConfig, aiConfig } from "@/config";'),
		`import { ${constants.join(", ")} } from "./ai.constants";`,
		...when(usageLog, 'import { logUsage } from "./usage.logger";')
	];

	return {
		name: "ai.module.ts",
		path: AI_DIR,
		content: `
${imports.join("\n")}

/** Global: inject AiService and call a model by its name. Without its API key a provider fails only when it is called */
@Module({
  imports: [
    AiModule.forRootAsync({
      isGlobal: true,
      ${withConfig ? "inject: [aiConfig.KEY],\n      " : ""}useFactory: (${withConfig ? "config: AiConfig" : ""}) => {
        ${providers.map((provider) => providerDeclaration(provider, withConfig)).join("\n        ")}
        return {
          models: {
            ${models.join(",\n            ")}
          },
          defaults: {
            timeout: AI_LIMITS.TIMEOUT,
            retry: { attempts: AI_LIMITS.ATTEMPTS },
            maxOutputTokens: AI_LIMITS.MAX_OUTPUT_TOKENS,
            maxSteps: AI_LIMITS.MAX_STEPS,
            budget: { maxTokens: AI_LIMITS.MAX_TOKENS }
          }${usageLog ? ",\n          onUsage: logUsage" : ""}
        };
      }
    })
  ]
})
export class AppAiModule {}
`.trim()
	};
}

const usageLoggerTemplate: GeneratedFile = {
	name: "usage.logger.ts",
	path: AI_DIR,
	content: `
import type { AiUsageEvent } from "@nestjs/ai";
import { Logger } from "@nestjs/common";

const logger = new Logger("AiUsage");

/** One line per model call that answered. Give the models a \`pricing\` to get the cost too */
export function logUsage({ label, model, usage, cost, durationMs, fallback }: AiUsageEvent): void {
  const price = cost === undefined ? "" : \`, cost \${cost.toFixed(4)}\`;
  logger.log(
    \`\${label ?? "call"} on \${model.modelId}\${fallback ? " (fallback)" : ""}: \${usage.inputTokens} in, \${usage.outputTokens} out, \${Math.round(durationMs)} ms\${price}\`
  );
}
`.trim()
};

export function aiFiles(settings: AiSettings): GeneratedFile[] {
	return [constantsTemplate(settings), ...when(settings.usageLog, usageLoggerTemplate), moduleTemplate(settings)];
}

export const AI_USAGE: UsageNote = {
	title: "AI",
	text: "Inject `AiService` and call a model by its name in `src/modules/ai/ai.constants.ts`.",
	code: `
import { AiService } from "@nestjs/ai";
import { Injectable } from "@nestjs/common";
import * as z from "zod";
import { AiModel } from "@/modules/ai/ai.constants";

const Summary = z.object({ title: z.string(), points: z.array(z.string()) });

@Injectable()
export class SummariesService {
  public constructor(private readonly ai: AiService) {}

  public async summarize(text: string): Promise<z.infer<typeof Summary>> {
    const { object } = await this.ai.generateObject({
      model: AiModel.FAST,
      label: "summary",
      schema: Summary,
      instructions: "Summarize the text of the user.",
      prompt: text
    });
    return object;
  }
}`
};
