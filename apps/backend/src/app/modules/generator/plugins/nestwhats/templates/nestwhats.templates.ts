import type { NestVersionVariants } from "../../../../../constants/nest-versions.js";
import type { NpmPackageKey } from "../../../../../constants/packages/index.js";

/**
 * NestWhats templates - WhatsApp bot framework for NestJS
 */

const nestwhatsV1ModuleTemplate = {
	name: "nestwhats.module.ts",
	path: "src/modules/nestwhats",
	content: `
import { Module } from "@nestjs/common";
import { NestWhatsModule as NestWhatsModuleCore } from "nestwhats";
import { NestWhatsService } from "./nestwhats.service";

@Module({
  imports: [
    NestWhatsModuleCore.forRoot({
      prefix: "!"
    })
  ],
  providers: [NestWhatsService]
})
export class NestWhatsWrapperModule {}
`.trim()
};

const nestwhatsV1ServiceTemplate = {
	name: "nestwhats.service.ts",
	path: "src/modules/nestwhats",
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { Context, On, Once, ContextOf } from "nestwhats";
import { Client } from "whatsapp-web.js";

@Injectable()
export class NestWhatsService {
  private readonly logger = new Logger(NestWhatsService.name);

  public constructor(private readonly client: Client) {}

  @Once("ready")
  public onReady() {
    this.logger.log(\`Bot logged in as \${this.client.info.pushname}\`);
  }

  @On("message_create")
  public onMessageCreate(@Context() [message]: ContextOf<"message_create">) {
    this.logger.log(message);
  }
}
`.trim()
};

/** NestWhats 4: platform-agnostic core, the WhatsApp client comes from a platform adapter */
const nestwhatsV4ModuleTemplate = {
	name: "nestwhats.module.ts",
	path: "src/modules/nestwhats",
	content: `
import { Module } from "@nestjs/common";
import { NestWhatsModule as NestWhatsModuleCore } from "nestwhats";
import { WhatsAppWebJsAdapterFactory } from "@nestwhats/platform-whatsapp-web.js";
import { LocalAuth } from "whatsapp-web.js";
import { NestWhatsService } from "./nestwhats.service";

@Module({
  imports: [
    NestWhatsModuleCore.forRoot({
      adapter: new WhatsAppWebJsAdapterFactory({ authStrategy: new LocalAuth() })
    })
  ],
  providers: [NestWhatsService]
})
export class NestWhatsWrapperModule {}
`.trim()
};

const nestwhatsV4ServiceTemplate = {
	name: "nestwhats.service.ts",
	path: "src/modules/nestwhats",
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { Context, On, Once, type ContextOf } from "nestwhats";

@Injectable()
export class NestWhatsService {
  private readonly logger = new Logger(NestWhatsService.name);

  @On("qr")
  public onQr(@Context() [, qr]: ContextOf<"qr">) {
    this.logger.log(\`Scan the QR code to log in: \${qr}\`);
  }

  @Once("ready")
  public onReady(@Context() [client]: ContextOf<"ready">) {
    this.logger.log(\`WhatsApp client "\${client.name}" is ready\`);
  }

  @On("messageUpsert")
  public onMessage(@Context() [, message]: ContextOf<"messageUpsert">) {
    this.logger.log(message.body);
  }
}
`.trim()
};

/** NestJS 11 keeps NestWhats 1 (whatsapp-web.js built in); NestJS 12 needs NestWhats 4 and its platform adapter */
export const nestwhatsTemplates: NestVersionVariants<{
	module: typeof nestwhatsV1ModuleTemplate;
	service: typeof nestwhatsV1ServiceTemplate;
	packages: NpmPackageKey[];
}> = {
	"11": {
		module: nestwhatsV1ModuleTemplate,
		service: nestwhatsV1ServiceTemplate,
		packages: ["nestwhats", "whatsapp-web.js"]
	},
	"12": {
		module: nestwhatsV4ModuleTemplate,
		service: nestwhatsV4ServiceTemplate,
		packages: ["nestwhats", "@nestwhats/platform-whatsapp-web.js", "whatsapp-web.js"]
	}
};
