import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { ApiDocsContribution } from "../../../core/api-docs.js";
import { COMMON_GUARDS_DIR } from "../../../core/project-layout.js";
import { when } from "../../../core/template-utils.js";
import type { UsageNote } from "../../../core/usage-notes.js";
import type { SqlDatabase } from "../../database/databases.js";
import { type StoreKitPackage, storeKitMigration, storeKitProvider } from "../../typeorm/templates/index.js";

export const OUTBOX_DIR = "src/modules/outbox";

/** The database of the application, where messages join its transactions, or one process's memory */
export const OUTBOX_STORES = ["typeorm", "memory"] as const;
export type OutboxStoreName = (typeof OUTBOX_STORES)[number];

/** Databases the package ships a store for */
export const OUTBOX_DATABASES: SqlDatabase[] = ["postgres", "mysql", "mariadb"];

export const OUTBOX_EXTENSIONS = ["dead-letters"] as const;
export type OutboxExtension = (typeof OUTBOX_EXTENSIONS)[number];

export interface OutboxSettings {
	store: OutboxStoreName;
	/** Set with the TypeORM store */
	database: SqlDatabase | undefined;
	deadLetters: boolean;
	authentication: boolean;
}

const OUTBOX_KIT: StoreKitPackage = {
	name: "@nestjs/outbox",
	storage: "OutboxStorage",
	postgresStore: "PostgresOutboxStore",
	mysqlStore: "MySqlOutboxStore"
};

const outboxConstantsTemplate: GeneratedFile = {
	name: "outbox.constants.ts",
	path: OUTBOX_DIR,
	content: `
/** How long a message waits when nothing calls outbox.notify() after the commit */
export const OUTBOX_POLL_INTERVAL = "1s";
/** How long the messages an instance claimed stay its own; if it crashes, another takes them over after this */
export const OUTBOX_LEASE = "30s";
/** A handler that takes longer counts as a failed attempt: keep it well below the lease */
export const OUTBOX_PUBLISH_TIMEOUT = "10s";
/** Then the message moves to the dead letters. Size it so the outages you expect don't use it up */
export const OUTBOX_ATTEMPTS = 10;
export const OUTBOX_RETRY_DELAY = "1s";
export const OUTBOX_MAX_RETRY_DELAY = "1m";
`.trim()
};

const MEMORY_STORE_PROVIDER = `{
      provide: InMemoryOutboxStore,
      inject: [OutboxStorage],
      useFactory: (storage: OutboxStorage) => {
        const store = new InMemoryOutboxStore();
        storage.registerSource({ messages: store, inbox: store });
        return store;
      }
    }`;

function outboxModuleTemplate(settings: OutboxSettings): GeneratedFile {
	const { store, database, deadLetters } = settings;
	const typeorm = store === "typeorm";
	const kit = storeKitProvider(OUTBOX_KIT, database);
	const imports = [
		'import { Module } from "@nestjs/common";',
		`import { ${typeorm ? "" : "InMemoryOutboxStore, "}OutboxModule, OutboxStorage } from "@nestjs/outbox";`,
		...when(typeorm, ...kit.imports),
		...when(deadLetters, 'import { OutboxAdminController } from "./outbox-admin.controller";'),
		`import {
  OUTBOX_ATTEMPTS,
  OUTBOX_LEASE,
  OUTBOX_MAX_RETRY_DELAY,
  OUTBOX_POLL_INTERVAL,
  OUTBOX_PUBLISH_TIMEOUT,
  OUTBOX_RETRY_DELAY
} from "./outbox.constants";`
	];
	const storage = typeorm
		? "Messages live in the application's database, so they commit or roll back with your rows, and any instance relays them"
		: "Messages live in this process: lost on restart and outside your database's transactions. Register a store on your\n * database before running in production";
	return {
		name: "outbox.module.ts",
		path: OUTBOX_DIR,
		content: `
${imports.join("\n")}

/**
 * Global: inject Outbox anywhere, and mark the methods that receive the messages with @OnOutboxMessage().
 * ${storage}
 */
@Module({
  imports: [
    OutboxModule.forRoot({
      relay: { pollInterval: OUTBOX_POLL_INTERVAL, lease: OUTBOX_LEASE, publishTimeout: OUTBOX_PUBLISH_TIMEOUT },
      retry: { attempts: OUTBOX_ATTEMPTS, backoff: { delay: OUTBOX_RETRY_DELAY, maxDelay: OUTBOX_MAX_RETRY_DELAY } }
    })
  ],${deadLetters ? "\n  controllers: [OutboxAdminController]," : ""}
  providers: [
    ${typeorm ? kit.provider : MEMORY_STORE_PROVIDER}
  ]${typeorm ? "" : ",\n  exports: [InMemoryOutboxStore]"}
})
export class AppOutboxModule {}
`.trim()
	};
}

export const adminTokenDocs: ApiDocsContribution = {
	builder: ['addApiKey({ type: "apiKey", in: "header", name: "x-admin-token" }, "admin-token")'],
	rules: [{ on: "@UseGuards(AdminTokenGuard", add: ['ApiSecurity("admin-token")'] }]
};

/** Guard that compares the x-admin-token header with a variable of .env; outbox and webhooks share it */
export const adminTokenGuardTemplate: GeneratedFile = {
	name: "admin-token.guard.ts",
	path: COMMON_GUARDS_DIR,
	content: `
import { createHash, timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, mixin, type Type } from "@nestjs/common";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Lets a request through when its x-admin-token header matches the \`variable\` of .env; without it the routes stay closed */
export function AdminTokenGuard(variable: string): Type<CanActivate> {
  class AdminToken implements CanActivate {
    public canActivate(context: ExecutionContext): boolean {
      const { headers } = context.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
      const expected = process.env[variable];
      const given = headers["x-admin-token"];
      return !!expected && typeof given === "string" && timingSafeEqual(digest(given), digest(expected));
    }
  }
  return mixin(AdminToken);
}
`.trim()
};

const outboxAdminControllerTemplate = (authentication: boolean): GeneratedFile => ({
	name: "outbox-admin.controller.ts",
	path: OUTBOX_DIR,
	content: `${authentication ? '\nimport { Public } from "@nestjs/authentication";' : ""}
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { OutboxDeadLetters, OutboxRelay } from "@nestjs/outbox";
import { AdminTokenGuard } from "@/common/guards/admin-token.guard";

/** Dead letters carry whole payloads, customer data included: give the token only to who may see it */
${authentication ? "// No signed-in user: AdminTokenGuard checks the token\n@Public()\n" : ""}@Controller("outbox")
@UseGuards(AdminTokenGuard("OUTBOX_ADMIN_TOKEN"))
export class OutboxAdminController {
  public constructor(
    private readonly deadLetters: OutboxDeadLetters,
    private readonly relay: OutboxRelay
  ) {}

  /** lagMs and deadLetters are the numbers to alert on */
  @Get("stats")
  public stats() {
    return this.relay.stats();
  }

  @Get("dead-letters")
  public list(@Query("topic") topic?: string) {
    return this.deadLetters.list({ topic });
  }

  /** Same id, fresh retries: handlers that already processed the message skip it */
  @Post("dead-letters/:id/requeue")
  @HttpCode(HttpStatus.NO_CONTENT)
  public async requeue(@Param("id", ParseUUIDPipe) id: string): Promise<void> {
    if ((await this.deadLetters.requeue(id)) === 0) throw new NotFoundException(\`Dead letter \${id} not found\`);
  }

  @Delete("dead-letters/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  public async purge(@Param("id", ParseUUIDPipe) id: string): Promise<void> {
    if ((await this.deadLetters.purge(id)) === 0) throw new NotFoundException(\`Dead letter \${id} not found\`);
  }
}
`.trim()
});

export function outboxFiles(settings: OutboxSettings): GeneratedFile[] {
	const typeorm = settings.store === "typeorm";
	return [
		outboxConstantsTemplate,
		outboxModuleTemplate(settings),
		...when(typeorm, storeKitMigration(OUTBOX_KIT, settings.database, { name: "Outbox", timestamp: "1790000000003" })),
		...when(settings.deadLetters, adminTokenGuardTemplate, outboxAdminControllerTemplate(settings.authentication))
	];
}

export function outboxUsage(store: OutboxStoreName): UsageNote {
	const typeorm = store === "typeorm";
	const name = typeorm ? "dataSource" : "store";
	return {
		title: "Outbox",
		text: "Messages saved with `outbox.add()` in a transaction reach the methods with `@OnOutboxMessage()` after it commits, and never if it rolls back.",
		code: `
import { Injectable } from "@nestjs/common";
import { ${typeorm ? "" : "InMemoryOutboxStore, "}OnOutboxMessage, Outbox } from "@nestjs/outbox";
${typeorm ? 'import { DataSource } from "typeorm";\n' : ""}
@Injectable()
export class DocumentsService {
  public constructor(
    private readonly ${name}: ${typeorm ? "DataSource" : "InMemoryOutboxStore"},
    private readonly outbox: Outbox
  ) {}

  public async publish(id: string): Promise<void> {
    await this.${name}.transaction(async (transaction) => {
      // Your own rows go here, with the same transaction
      await this.outbox.add(transaction, { topic: "document.published", payload: { id } });
    });
    this.outbox.notify();
  }

  @OnOutboxMessage("document.published", { consumer: "index" })
  public async index(document: { id: string }): Promise<void> {}
}`
	};
}
