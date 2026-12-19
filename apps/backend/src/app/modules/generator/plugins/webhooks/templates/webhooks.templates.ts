import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { SqlDatabase } from "../../database/databases.js";
import { adminTokenGuardTemplate, OUTBOX_STORES, type OutboxStoreName } from "../../outbox/templates/index.js";
import { SCHEDULED_JOB_IMPORT } from "../../schedule/templates/index.js";
import { type StoreKitPackage, storeKitMigration, storeKitProvider } from "../../typeorm/templates/index.js";

export const WEBHOOKS_DIR = "src/modules/webhooks";

export const WEBHOOK_STORES = OUTBOX_STORES;

/** Databases the package ships a store for; it refuses MariaDB at startup */
export const WEBHOOK_DATABASES: SqlDatabase[] = ["postgres", "mysql"];

export const WEBHOOK_EXTENSIONS = ["webhook-routes"] as const;
export type WebhookExtension = (typeof WEBHOOK_EXTENSIONS)[number];

export interface WebhooksSettings {
	store: OutboxStoreName;
	/** Set with the TypeORM store */
	database: SqlDatabase | undefined;
	/** Routes to subscribe endpoints and follow their deliveries */
	routes: boolean;
	authentication: boolean;
	withConfig: boolean;
}

const WEBHOOKS_KIT: StoreKitPackage = {
	name: "@nestjs/webhooks",
	storage: "WebhooksStorage",
	postgresStore: "PostgresWebhookStore",
	mysqlStore: "MySqlWebhookStore"
};

export const webhooksConfigNamespace: ConfigNamespace = {
	name: "webhooks",
	validators: ["IsBooleanString", "IsOptional", "IsString"],
	environment: `
  @IsOptional()
  @IsString()
  public WEBHOOKS_ENCRYPTION_KEY?: string;

  @IsOptional()
  @IsBooleanString()
  public WEBHOOKS_ALLOW_LOCAL?: string;
`,
	config: `
  encryptionKey: env.WEBHOOKS_ENCRYPTION_KEY,
  allowLocal: env.WEBHOOKS_ALLOW_LOCAL === "true"
`
};

const constantsTemplate: GeneratedFile = {
	name: "webhooks.constants.ts",
	path: WEBHOOKS_DIR,
	content: `
/** Types this API sends. Subscribers depend on them: add new ones, never rename */
export enum WebhookType {
  PING = "ping"
}

/** 5s, 20s, 80s... up to a day between attempts: about two days in all */
export const WEBHOOK_ATTEMPTS = 10;
export const WEBHOOK_RETRY_DELAY = "5s";
export const WEBHOOK_RETRY_FACTOR = 4;
export const WEBHOOK_MAX_RETRY_DELAY = "1d";
/** An endpoint that failed every attempt for this long is switched off */
export const WEBHOOK_DISABLE_AFTER = "5d";
export const WEBHOOK_TIMEOUT = "15s";
/** The log of deliveries is kept this long */
export const WEBHOOK_LOG_RETENTION = "30d";
`.trim()
};

const pruneJobTemplate: GeneratedFile = {
	name: "webhook-prune.job.ts",
	path: WEBHOOKS_DIR,
	content: `
import { Injectable, Logger } from "@nestjs/common";
import { CronExpression } from "@nestjs/schedule";
import { WebhookDeliveries } from "@nestjs/webhooks";
${SCHEDULED_JOB_IMPORT}
import { WEBHOOK_LOG_RETENTION } from "./webhooks.constants";

/** The package never deletes its log by itself */
@Injectable()
export class WebhookPruneJob {
  private readonly logger = new Logger(WebhookPruneJob.name);

  public constructor(private readonly deliveries: WebhookDeliveries) {}

  @ScheduledJob("webhook-prune", CronExpression.EVERY_DAY_AT_4AM)
  public async prune(): Promise<void> {
    const pruned = await this.deliveries.prune(WEBHOOK_LOG_RETENTION);
    if (pruned > 0) this.logger.log(\`Pruned \${pruned} old webhook deliveries\`);
  }
}
`.trim()
};

function moduleTemplate({ store, database, routes, withConfig }: WebhooksSettings): GeneratedFile {
	const typeorm = store === "typeorm";
	const kit = storeKitProvider(WEBHOOKS_KIT, database);
	const imports = [
		'import { Module } from "@nestjs/common";',
		`import { WebhooksModule${typeorm ? ", WebhooksStorage" : ""} } from "@nestjs/webhooks";`,
		...when(typeorm, ...kit.imports),
		...when(withConfig, 'import { type WebhooksConfig, webhooksConfig } from "@/config";'),
		...when(
			routes,
			'import { WebhookDeliveriesController } from "./webhook-deliveries.controller";',
			'import { WebhookEndpointsController } from "./webhook-endpoints.controller";'
		),
		...when(typeorm, 'import { WebhookPruneJob } from "./webhook-prune.job";'),
		`import {
  WEBHOOK_ATTEMPTS,
  WEBHOOK_DISABLE_AFTER,
  WEBHOOK_MAX_RETRY_DELAY,
  WEBHOOK_RETRY_DELAY,
  WEBHOOK_RETRY_FACTOR,
  WEBHOOK_TIMEOUT,
  WebhookType
} from "./webhooks.constants";`
	];
	const source = withConfig
		? {
				head: "inject: [webhooksConfig.KEY],\n      useFactory: ({ encryptionKey, allowLocal",
				tail: " }: WebhooksConfig) => ({"
			}
		: {
				head: `useFactory: () => {
        const encryptionKey = process.env.WEBHOOKS_ENCRYPTION_KEY;
        const allowLocal = process.env.WEBHOOKS_ALLOW_LOCAL === "true";
        return {`,
				tail: ""
			};
	const factory = `${source.head}${source.tail}
        // dispatch() and new endpoints refuse any other type
        eventTypes: Object.values(WebhookType),
        retry: {
          attempts: WEBHOOK_ATTEMPTS,
          backoff: { delay: WEBHOOK_RETRY_DELAY, factor: WEBHOOK_RETRY_FACTOR, maxDelay: WEBHOOK_MAX_RETRY_DELAY }
        },
        disableEndpointAfter: WEBHOOK_DISABLE_AFTER,
        // Without allowLocal only public https:// addresses are accepted: subscribers choose the URL
        delivery: { timeout: WEBHOOK_TIMEOUT, allowHttp: allowLocal, allowPrivateNetworks: allowLocal },
        encryption: encryptionKey ? { keys: [encryptionKey] } : undefined${
					typeorm
						? ""
						: `,
        // Endpoints and deliveries are lost on restart: register a store on your database before running in production
        allowInMemoryStorage: true`
				}
      ${withConfig ? "})" : "};\n      }"}`;
	const providers = when(typeorm, kit.provider, "WebhookPruneJob");
	return {
		name: "webhooks.module.ts",
		path: WEBHOOKS_DIR,
		content: `
${imports.join("\n")}

/**
 * Global: inject Webhooks anywhere and call dispatch() in the transaction of your data; the outbox hands it over after
 * the commit
 */
@Module({
  imports: [
    WebhooksModule.forRootAsync({
      ${factory}
    })
  ]${routes ? ",\n  controllers: [WebhookEndpointsController, WebhookDeliveriesController]" : ""}${
		providers.length > 0 ? `,\n  providers: [\n    ${providers.join(",\n    ")}\n  ]` : ""
	}
})
export class AppWebhooksModule {}
`.trim()
	};
}

const errorFilterTemplate: GeneratedFile = {
	name: "webhooks-error.filter.ts",
	path: WEBHOOKS_DIR,
	content: `
import { type ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { WebhooksError } from "@nestjs/webhooks";

/** The errors of the package carry their status: 400 for a URL it refuses, 404 for an unknown endpoint */
@Catch(WebhooksError)
export class WebhooksErrorFilter extends BaseExceptionFilter {
  public override catch(error: WebhooksError, host: ArgumentsHost): void {
    const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
    super.catch(status ? new HttpException(error.message, status, { cause: error }) : error, host);
  }
}
`.trim()
};

const dtoFiles: GeneratedFile[] = [
	{
		name: "create-webhook-endpoint.dto.ts",
		path: `${WEBHOOKS_DIR}/dto`,
		content: `
import { ArrayNotEmpty, IsArray, IsOptional, IsString } from "class-validator";

/** The package checks the URL and the types themselves */
export class CreateWebhookEndpointDto {
  @IsString()
  public url!: string;

  /** Values of WebhookType, or * for all of them */
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  public eventTypes!: string[];

  @IsOptional()
  @IsString()
  public description?: string;
}
`.trim()
	},
	{
		name: "update-webhook-endpoint.dto.ts",
		path: `${WEBHOOKS_DIR}/dto`,
		content: `
import { ArrayNotEmpty, IsArray, IsBoolean, IsOptional, IsString } from "class-validator";

/** Only what is sent changes */
export class UpdateWebhookEndpointDto {
  @IsOptional()
  @IsString()
  public url?: string;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  public eventTypes?: string[];

  @IsOptional()
  @IsString()
  public description?: string;

  @IsOptional()
  @IsBoolean()
  public enabled?: boolean;
}
`.trim()
	},
	{
		name: "index.ts",
		path: `${WEBHOOKS_DIR}/dto`,
		content: 'export * from "./create-webhook-endpoint.dto";\nexport * from "./update-webhook-endpoint.dto";'
	}
];

const publicImport = (authentication: boolean) =>
	authentication ? 'import { Public } from "@nestjs/authentication";\n' : "";
const publicDecorator = (authentication: boolean) =>
	authentication ? "// No signed-in user: AdminTokenGuard checks the token\n@Public()\n" : "";

const endpointsControllerTemplate = (authentication: boolean): GeneratedFile => ({
	name: "webhook-endpoints.controller.ts",
	path: WEBHOOKS_DIR,
	content: `
${publicImport(authentication)}import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseFilters,
  UseGuards,
  UsePipes,
  ValidationPipe
} from "@nestjs/common";
import { WebhookEndpoints } from "@nestjs/webhooks";
import { AdminTokenGuard } from "@/common/guards/admin-token.guard";
import { CreateWebhookEndpointDto, UpdateWebhookEndpointDto } from "./dto";
import { WebhooksErrorFilter } from "./webhooks-error.filter";

/**
 * Who receives the webhooks. To let each customer manage its own, pass its id as the tenant of every call here and of
 * dispatch()
 */
${publicDecorator(authentication)}@Controller("webhook-endpoints")
@UseGuards(AdminTokenGuard("WEBHOOKS_ADMIN_TOKEN"))
@UseFilters(WebhooksErrorFilter)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class WebhookEndpointsController {
  public constructor(private readonly endpoints: WebhookEndpoints) {}

  /** The answer has the signing secret, shown this once */
  @Post()
  public create(@Body() dto: CreateWebhookEndpointDto) {
    return this.endpoints.create(dto);
  }

  @Get()
  public list() {
    return this.endpoints.list();
  }

  @Get(":id")
  public async findOne(@Param("id") id: string) {
    const endpoint = await this.endpoints.get(id);
    if (!endpoint) throw new NotFoundException(\`Webhook endpoint \${id} not found\`);
    return endpoint;
  }

  @Patch(":id")
  public update(@Param("id") id: string, @Body() dto: UpdateWebhookEndpointDto) {
    return this.endpoints.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  public async remove(@Param("id") id: string): Promise<void> {
    await this.endpoints.delete(id);
  }

  /** The old secret keeps signing for 24 hours, so the subscriber switches without a gap */
  @Post(":id/rotate-secret")
  @HttpCode(HttpStatus.OK)
  public async rotateSecret(@Param("id") id: string) {
    return { secret: await this.endpoints.rotateSecret(id) };
  }
}
`.trim()
});

const deliveriesControllerTemplate = (authentication: boolean): GeneratedFile => ({
	name: "webhook-deliveries.controller.ts",
	path: WEBHOOKS_DIR,
	content: `
${publicImport(authentication)}import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  UseFilters,
  UseGuards
} from "@nestjs/common";
import { WebhookDeliveries } from "@nestjs/webhooks";
import { AdminTokenGuard } from "@/common/guards/admin-token.guard";
import { WebhooksErrorFilter } from "./webhooks-error.filter";

/** What was sent, how each attempt went, and a way to send it again */
${publicDecorator(authentication)}@Controller("webhook-deliveries")
@UseGuards(AdminTokenGuard("WEBHOOKS_ADMIN_TOKEN"))
@UseFilters(WebhooksErrorFilter)
export class WebhookDeliveriesController {
  public constructor(private readonly deliveries: WebhookDeliveries) {}

  /** Newest first */
  @Get()
  public list(@Query("endpointId") endpointId?: string, @Query("type") type?: string) {
    return this.deliveries.list({ endpointId, type });
  }

  /** lagMs, how long the most overdue delivery has waited, is the number to alert on */
  @Get("stats")
  public stats() {
    return this.deliveries.stats();
  }

  /** The message and every attempt, with the status code and the start of the response */
  @Get(":id")
  public async findOne(@Param("id") id: string) {
    const delivery = await this.deliveries.get(id);
    if (!delivery) throw new NotFoundException(\`Webhook delivery \${id} not found\`);
    return delivery;
  }

  /** Same webhook-id and body: a subscriber that keeps the ids it saw skips the repeated one */
  @Post(":id/retry")
  @HttpCode(HttpStatus.OK)
  public async retry(@Param("id") id: string) {
    return { retried: await this.deliveries.retry(id) };
  }
}
`.trim()
});

export function webhooksFiles(settings: WebhooksSettings): GeneratedFile[] {
	const { store, database, routes, authentication } = settings;
	return [
		constantsTemplate,
		moduleTemplate(settings),
		...when(store === "typeorm", pruneJobTemplate),
		...when(
			store === "typeorm",
			storeKitMigration(WEBHOOKS_KIT, database, { name: "Webhooks", timestamp: "1790000000006" })
		),
		...when(
			routes,
			adminTokenGuardTemplate,
			errorFilterTemplate,
			...dtoFiles,
			endpointsControllerTemplate(authentication),
			deliveriesControllerTemplate(authentication)
		)
	];
}

export function webhooksUsage(store: OutboxStoreName): UsageNote {
	const { source, handle, name } =
		store === "typeorm"
			? { source: 'import { DataSource } from "typeorm";', handle: "DataSource", name: "dataSource" }
			: {
					source: 'import { InMemoryOutboxStore } from "@nestjs/outbox";',
					handle: "InMemoryOutboxStore",
					name: "store"
				};
	return {
		title: "Webhooks",
		text: "Add the types you send to `WebhookType`, and dispatch them in the transaction of your data: the webhook leaves only if it commits. To receive webhooks, add the sender and its secret to `receivers` in `webhooks.module.ts`, and put `@VerifyWebhook(name)` on the route.",
		code: `
${source.replace(/.*typeorm.*/, "")}
import { Injectable } from "@nestjs/common";
import { Webhooks } from "@nestjs/webhooks";
${store === "typeorm" ? source : ""}
import { WebhookType } from "@/modules/webhooks/webhooks.constants";

@Injectable()
export class PingService {
  public constructor(
    private readonly ${name}: ${handle},
    private readonly webhooks: Webhooks
  ) {}

  public async ping(): Promise<void> {
    await this.${name}.transaction(async (transaction) => {
      await this.webhooks.dispatch(transaction, { type: WebhookType.PING, data: {} });
    });
    this.webhooks.notify();
  }
}`.replace(/\n\n(?=import)/g, "\n")
	};
}
