import type { NpmPackageKey } from "../../../../../constants/packages/index.js";

/**
 * NestWhats templates - WhatsApp bot framework for NestJS
 *
 * NestWhats is platform-agnostic: each WhatsApp library comes from an adapter package
 */

export const NESTWHATS_PLATFORMS = ["whatsapp-web.js", "baileys"] as const;
export type NestWhatsPlatform = (typeof NESTWHATS_PLATFORMS)[number];

interface PlatformTemplate {
	packages: NpmPackageKey[];
	imports: string;
	factory: string;
	adapter: string;
	/** Client name when more than one platform is selected */
	clientName: string;
}

const platformTemplates: Record<NestWhatsPlatform, PlatformTemplate> = {
	"whatsapp-web.js": {
		// Default import: the package is CommonJS and Node.js finds no named exports in it from ESM
		packages: ["@nestwhats/platform-whatsapp-web.js", "whatsapp-web.js"],
		imports: `import { WhatsAppWebJsAdapterFactory } from "@nestwhats/platform-whatsapp-web.js";
import wwebjs from "whatsapp-web.js";`,
		factory: "WhatsAppWebJsAdapterFactory",
		adapter: "new WhatsAppWebJsAdapterFactory({ authStrategy: new wwebjs.LocalAuth() })",
		clientName: "wwebjs"
	},
	baileys: {
		packages: ["@nestwhats/platform-baileys", "baileys"],
		imports: 'import { BaileysAdapterFactory } from "@nestwhats/platform-baileys";',
		factory: "BaileysAdapterFactory",
		adapter: 'new BaileysAdapterFactory({ authDir: ".baileys_auth" })',
		clientName: "baileys"
	}
};

const BAILEYS_RECONNECT = `,
      // Baileys never reconnects by itself, and even pairing ends with the socket closed
      reconnect: {}`;

function nestwhatsModuleTemplate(platforms: readonly NestWhatsPlatform[]) {
	const selected = platforms.map((platform) => platformTemplates[platform]);
	const multiple = selected.length > 1;
	const reconnect = platforms.includes("baileys") ? BAILEYS_RECONNECT : "";

	const connection = multiple
		? `adapters: [
        ${selected.map(({ adapter }) => adapter).join(",\n        ")}
      ],
      clients: [
        ${selected
					.map(({ factory, clientName }) => `new NestWhatsClientConfig(${factory}, { name: "${clientName}" })`)
					.join(",\n        ")}
      ]`
		: `adapter: ${selected[0].adapter}`;

	return {
		name: "nestwhats.module.ts",
		path: "src/modules/nestwhats",
		content: `
import { Module } from "@nestjs/common";
import { ${multiple ? "NestWhatsClientConfig, " : ""}NestWhatsModule as NestWhatsModuleCore } from "nestwhats";
${selected.map(({ imports }) => imports).join("\n")}
import { NestWhatsService } from "./nestwhats.service";

@Module({
  imports: [
    NestWhatsModuleCore.forRoot({
      ${connection}${reconnect}
    })
  ],
  providers: [NestWhatsService]
})
export class NestWhatsWrapperModule {}
`.trim()
	};
}

const nestwhatsServiceTemplate = {
	name: "nestwhats.service.ts",
	path: "src/modules/nestwhats",
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { Context, On, Once, type ContextOf } from "nestwhats";

@Injectable()
export class NestWhatsService {
  private readonly logger = new Logger(NestWhatsService.name);

  @On("qr")
  public onQr(@Context() [client, qr]: ContextOf<"qr">) {
    this.logger.log(\`[\${client.name}] Scan the QR code to log in: \${qr}\`);
  }

  @Once("ready")
  public onReady(@Context() [client]: ContextOf<"ready">) {
    this.logger.log(\`WhatsApp client "\${client.name}" is ready\`);
  }

  @On("messageUpsert")
  public onMessage(@Context() [client, message]: ContextOf<"messageUpsert">) {
    this.logger.log(\`[\${client.name}] \${message.body}\`);
  }
}
`.trim()
};

export function nestwhatsTemplates(platforms: readonly NestWhatsPlatform[]) {
	const packages: NpmPackageKey[] = [
		"nestwhats",
		...platforms.flatMap((platform) => platformTemplates[platform].packages)
	];
	return { module: nestwhatsModuleTemplate(platforms), service: nestwhatsServiceTemplate, packages };
}
