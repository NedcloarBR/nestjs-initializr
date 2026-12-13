import type { NpmPackageKey } from "../../../../../constants/packages/index.js";
import { randomSecret } from "../../../core/env-secrets.js";
import { ASSETS_DIR } from "../../../core/project-layout.js";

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
		name: "nestwhats.options.ts",
		path: PATH,
		content: `
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

// These values are read while the modules are being imported, before anything else loads the .env file
if (existsSync(".env")) loadEnvFile(".env");
${hasDashboard ? requireEnv : ""}
export const nestWhatsOptions = {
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
import { nestWhatsOptions } from "./nestwhats.options";

@Injectable()
export class NestWhatsWebhook${bind.implements} {${bind.constructor}
  ${hasDashboard ? "// Receives nothing until it is bound to a client in the dashboard\n  " : ""}@Webhook()
  @On("messageUpsert")
  public async onMessage(@Context() [client, message]: ContextOf<"messageUpsert">) {
    if (!nestWhatsOptions.webhookUrl) return;

    const response = await fetch(nestWhatsOptions.webhookUrl, {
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

/** File of each language in src/assets/i18n, next to the translations of the other modules */
const LOCALE_FILE = "whatsapp.json";

const translations = {
	"en-US": { "ping.response": "Pong! Your language is {{ locale }}." },
	"pt-BR": { "ping.response": "Pong! Seu idioma é {{ locale }}." }
};

const localesTemplate = {
	name: "nestwhats.locales.ts",
	path: PATH,
	content: `
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ASSETS_DIR } from "@/common/assets";

const I18N_DIR = join(ASSETS_DIR, "i18n");

/** src/assets/i18n/<locale>/${LOCALE_FILE} of every language, read once when the module is loaded */
export const locales: Record<string, Record<string, string>> = Object.fromEntries(
  readdirSync(I18N_DIR)
    .filter((locale) => existsSync(join(I18N_DIR, locale, "${LOCALE_FILE}")))
    .map((locale) => [locale, JSON.parse(readFileSync(join(I18N_DIR, locale, "${LOCALE_FILE}"), "utf8"))])
);
`.trim()
};

const translationFiles = Object.entries(translations).map(([locale, messages]) => ({
	name: LOCALE_FILE,
	path: `${ASSETS_DIR}/i18n/${locale}`,
	content: JSON.stringify(messages, null, 2)
}));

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

const configImport = 'import { nestWhatsOptions } from "./nestwhats.options";';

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
				? "NestWhatsDashboardModule.forRoot({ ...nestWhatsOptions.dashboard, webhook: true })"
				: "NestWhatsDashboardModule.forRoot(nestWhatsOptions.dashboard)",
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
			files: [localesTemplate, commandTemplate, ...translationFiles]
		}
	};

	return extensions.map((extension) => templates[extension]);
}
