import type { NpmPackageKey } from "../../../../../constants/packages/index.js";
import type { DockerContribution } from "../../../core/docker-contributions.js";
import { type BaileysSessionDatabase, baileysAuthStoreFiles, baileysStoreInjection } from "./baileys-auth.templates.js";
import { type ExtensionTemplate, extensionTemplates, type NestWhatsExtension } from "./extensions.templates.js";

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
	/** Where the platform keeps the WhatsApp credentials */
	sessionFolder: string;
}

const platformTemplates: Record<NestWhatsPlatform, PlatformTemplate> = {
	"whatsapp-web.js": {
		// Default import: the package is CommonJS and Node.js finds no named exports in it from ESM
		packages: ["@nestwhats/platform-whatsapp-web.js", "whatsapp-web.js"],
		imports: `import { WhatsAppWebJsAdapterFactory } from "@nestwhats/platform-whatsapp-web.js";
import wwebjs from "whatsapp-web.js";`,
		factory: "WhatsAppWebJsAdapterFactory",
		adapter: "new WhatsAppWebJsAdapterFactory({ authStrategy: new wwebjs.LocalAuth() })",
		clientName: "wwebjs",
		sessionFolder: ".wwebjs_auth"
	},
	baileys: {
		packages: ["@nestwhats/platform-baileys", "baileys"],
		imports: 'import { BaileysAdapterFactory } from "@nestwhats/platform-baileys";',
		factory: "BaileysAdapterFactory",
		adapter: 'new BaileysAdapterFactory({ authDir: ".baileys_auth" })',
		clientName: "baileys",
		sessionFolder: ".baileys_auth"
	}
};

/** Database module that keeps the sessions of Baileys, when they are not kept in files */
type SessionDatabase = BaileysSessionDatabase | undefined;

const BAILEYS_RECONNECT = `,
      // Baileys never reconnects by itself, and even pairing ends with the socket closed
      reconnect: {}`;

function nestwhatsModuleTemplate(
	platforms: readonly NestWhatsPlatform[],
	extensions: ExtensionTemplate[],
	sessionDatabase: SessionDatabase
) {
	const injection = sessionDatabase && baileysStoreInjection(sessionDatabase);
	const selected = platforms.map((platform) =>
		platform === "baileys" && injection
			? { ...platformTemplates.baileys, adapter: `new BaileysAdapterFactory({ authStore: ${injection.store} })` }
			: platformTemplates[platform]
	);
	const multiple = selected.length > 1;
	const providers = ["NestWhatsService", ...extensions.flatMap(({ provider }) => provider ?? [])];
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

	const imports = [
		...selected.map(({ imports }) => imports),
		...extensions.flatMap(({ imports }) => imports),
		...(injection ? [injection.imports] : [])
	];
	const clientNames = multiple
		? `\n      clientNames: [${selected.map(({ clientName }) => `"${clientName}"`).join(", ")}],`
		: "";
	// The sessions come from the database, so the options wait for its client
	const nestwhatsModule = injection
		? `NestWhatsModuleCore.forRootAsync({
      ${injection.async}${clientNames}
      useFactory: (${injection.parameter}) => ({
      ${connection}${reconnect}
      })
    })`
		: `NestWhatsModuleCore.forRoot({
      ${connection}${reconnect}
    })`;

	return {
		name: "nestwhats.module.ts",
		path: "src/modules/nestwhats",
		content: `
import { Module } from "@nestjs/common";
import { ${multiple ? "NestWhatsClientConfig, " : ""}NestWhatsModule as NestWhatsModuleCore } from "nestwhats";
${imports.join("\n")}
import { NestWhatsService } from "./nestwhats.service";

@Module({
  imports: [
    ${nestwhatsModule}${extensions.map(({ module }) => `,\n    ${module}`).join("")}
  ],
  providers: [${providers.join(", ")}]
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

function nestwhatsDocker(
	platforms: readonly NestWhatsPlatform[],
	extensions: readonly NestWhatsExtension[],
	sessionDatabase: SessionDatabase
): DockerContribution {
	const sessionFolders = platforms
		.filter((platform) => !(platform === "baileys" && sessionDatabase))
		.map((platform) => platformTemplates[platform].sessionFolder);
	// Published on the host only: the dashboard can log accounts out
	const ports = extensions.includes("dashboard") ? ["127.0.0.1:4000:4000"] : [];
	if (!platforms.includes("whatsapp-web.js")) return { ports, dataFolders: [...sessionFolders, ".nestwhats"] };

	return {
		ports,
		dataFolders: [...sessionFolders, ".wwebjs_cache", ".nestwhats"],
		// Chromium alone starts about 150 threads
		memory: "2g",
		pids: 500,
		installEnvironment: "PUPPETEER_SKIP_DOWNLOAD=true",
		runtimePackages: ["chromium"],
		// Docker blocks the namespaces of Chromium's own sandbox, so the container takes its place.
		// The Debian launcher only reads flags from /etc/chromium.d
		runtimeSetup: [
			`echo 'export CHROMIUM_FLAGS="$CHROMIUM_FLAGS --no-sandbox --disable-dev-shm-usage"' > /etc/chromium.d/docker`
		],
		runtimeEnvironment: [
			"PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium",
			"XDG_CONFIG_HOME=/tmp/.config",
			"XDG_CACHE_HOME=/tmp/.cache"
		]
	};
}

export function nestwhatsTemplates(
	platforms: readonly NestWhatsPlatform[],
	selectedExtensions: readonly NestWhatsExtension[],
	sessionDatabase?: SessionDatabase
) {
	const database = platforms.includes("baileys") ? sessionDatabase : undefined;
	const clientNames =
		platforms.length > 1 ? platforms.map((platform) => platformTemplates[platform].clientName) : ["default"];
	const extensions = extensionTemplates(selectedExtensions, clientNames);
	const packages: NpmPackageKey[] = [
		"nestwhats",
		...platforms.flatMap((platform) => platformTemplates[platform].packages),
		...extensions.flatMap((extension) => extension.packages)
	];
	return {
		files: [
			nestwhatsModuleTemplate(platforms, extensions, database),
			nestwhatsServiceTemplate,
			...(database ? baileysAuthStoreFiles(database) : []),
			...extensions.flatMap(({ files }) => files)
		],
		packages,
		env: extensions.flatMap(({ env }) => env),
		privateFolders: [
			...platforms.map((platform) => platformTemplates[platform].sessionFolder),
			".wwebjs_cache",
			".nestwhats"
		],
		docker: nestwhatsDocker(platforms, selectedExtensions, database)
	};
}
