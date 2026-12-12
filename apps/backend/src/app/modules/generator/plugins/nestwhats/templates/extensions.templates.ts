import type { NpmPackageKey } from "../../../../../constants/packages/index.js";
import { randomSecret } from "../../../core/env-secrets.js";

export const NESTWHATS_EXTENSIONS = ["dashboard", "webhook", "locale"] as const;
export type NestWhatsExtension = (typeof NESTWHATS_EXTENSIONS)[number];

const PATH = "src/modules/nestwhats";

export interface ExtensionTemplate {
	packages: NpmPackageKey[];
	/** Import lines of the wrapper module */
	imports: string[];
	/** Entry in the `imports` array of the wrapper module */
	module: string;
	provider?: string;
	env: string[];
	files: { name: string; path: string; content: string }[];
}

function configTemplate(extensions: readonly NestWhatsExtension[]) {
	const hasDashboard = extensions.includes("dashboard");
	const entries = [
		...(hasDashboard
			? [
					`dashboard: {
    port: Number(process.env.NESTWHATS_DASHBOARD_PORT || 4000),
    path: "dashboard",
    auth: { username: "admin", password: requireEnv("NESTWHATS_DASHBOARD_PASSWORD") }
  }`
				]
			: []),
		...(extensions.includes("webhook") ? ["webhookUrl: process.env.NESTWHATS_WEBHOOK_URL"] : [])
	];

	const requireEnv = `
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(\`\${name} is not set: the NestWhats dashboard can log accounts out and needs a password\`);
  return value;
}
`;

	return {
		name: "nestwhats.config.ts",
		path: PATH,
		content: `
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

// These values are read while the modules are being imported, before anything else loads the .env file
if (existsSync(".env")) loadEnvFile(".env");
${hasDashboard ? requireEnv : ""}
export const nestWhatsConfig = {
  ${entries.join(",\n  ")}
};
`.trim()
	};
}

function webhookTemplate(clientNames: readonly string[], hasDashboard: boolean) {
	const bind = hasDashboard
		? { imports: "", implements: "", constructor: "" }
		: {
				imports: ", type OnApplicationBootstrap",
				implements: " implements OnApplicationBootstrap",
				constructor: `
  public constructor(private readonly webhooks: NestWhatsWebhookService) {}

  // Webhook handlers receive nothing until they are bound to a client
  public onApplicationBootstrap() {
    for (const client of ${JSON.stringify(clientNames)}) {
      this.webhooks.register({ client });
    }
  }
`
			};

	return {
		name: "nestwhats.webhook.ts",
		path: PATH,
		content: `
import { Injectable${bind.imports} } from "@nestjs/common";
import { ${hasDashboard ? "" : "NestWhatsWebhookService, "}Webhook } from "@nestwhats/webhook";
import { Context, On, type ContextOf } from "nestwhats";
import { nestWhatsConfig } from "./nestwhats.config";

@Injectable()
export class NestWhatsWebhook${bind.implements} {${bind.constructor}
  ${hasDashboard ? "// Receives nothing until it is bound to a client in the dashboard\n  " : ""}@Webhook()
  @On("messageUpsert")
  public async onMessage(@Context() [client, message]: ContextOf<"messageUpsert">) {
    if (!nestWhatsConfig.webhookUrl) return;

    const response = await fetch(nestWhatsConfig.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client: client.name, chatId: message.chatId, body: message.body })
    });
    if (!response.ok) throw new Error(\`Webhook answered \${response.status}\`);
  }
}
`.trim()
	};
}

const localesTemplate = {
	name: "nestwhats.locales.ts",
	path: PATH,
	content: `
export const locales = {
  "en-US": { "ping.response": "Pong! Your language is {{ locale }}." },
  "pt-BR": { "ping.response": "Pong! Seu idioma é {{ locale }}." }
};
`.trim()
};

const commandTemplate = {
	name: "nestwhats.command.ts",
	path: PATH,
	content: `
import { Injectable } from "@nestjs/common";
import { CurrentLocale, CurrentTranslate, type TranslationFn } from "@nestwhats/locale";
import { Command, Msg, type NestWhatsMessage } from "nestwhats";

@Injectable()
export class NestWhatsCommand {
  @Command({ name: "ping", description: "Replies in the language of the sender" })
  public async onPing(
    @Msg() message: NestWhatsMessage,
    @CurrentTranslate() translate: TranslationFn,
    @CurrentLocale() locale: string
  ) {
    await message.reply(translate("ping.response", { locale }));
  }
}
`.trim()
};

const configImport = 'import { nestWhatsConfig } from "./nestwhats.config";';

export function extensionTemplates(
	extensions: readonly NestWhatsExtension[],
	clientNames: readonly string[]
): ExtensionTemplate[] {
	const hasDashboard = extensions.includes("dashboard");
	const hasWebhook = extensions.includes("webhook");

	const templates: Record<NestWhatsExtension, ExtensionTemplate> = {
		dashboard: {
			packages: ["@nestwhats/dashboard"],
			imports: ['import { NestWhatsDashboardModule } from "@nestwhats/dashboard";', configImport],
			module: hasWebhook
				? "NestWhatsDashboardModule.forRoot({ ...nestWhatsConfig.dashboard, webhook: true })"
				: "NestWhatsDashboardModule.forRoot(nestWhatsConfig.dashboard)",
			env: ["NESTWHATS_DASHBOARD_PORT=4000", `NESTWHATS_DASHBOARD_PASSWORD=${randomSecret("nestwhats-dashboard")}`],
			files: [configTemplate(extensions)]
		},
		webhook: {
			packages: ["@nestwhats/webhook"],
			imports: [
				'import { NestWhatsWebhookModule } from "@nestwhats/webhook";',
				'import { NestWhatsWebhook } from "./nestwhats.webhook";'
			],
			module: "NestWhatsWebhookModule.forRoot()",
			provider: "NestWhatsWebhook",
			env: ["NESTWHATS_WEBHOOK_URL="],
			files: [webhookTemplate(clientNames, hasDashboard), ...(hasDashboard ? [] : [configTemplate(extensions)])]
		},
		locale: {
			packages: ["@nestwhats/locale"],
			imports: [
				'import { DefaultLocaleAdapter, NestWhatsLocaleModule, PhoneCountryResolver } from "@nestwhats/locale";',
				'import { NestWhatsCommand } from "./nestwhats.command";',
				'import { locales } from "./nestwhats.locales";'
			],
			module: `NestWhatsLocaleModule.forRoot({
      adapter: new DefaultLocaleAdapter({ fallbackLocale: "en-US", locales }),
      resolvers: new PhoneCountryResolver()
    })`,
			provider: "NestWhatsCommand",
			env: [],
			files: [localesTemplate, commandTemplate]
		}
	};

	return extensions.map((extension) => templates[extension]);
}
