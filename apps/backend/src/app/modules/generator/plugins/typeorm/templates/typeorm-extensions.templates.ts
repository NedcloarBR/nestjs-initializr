import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { DatabaseScript } from "../../../core/database-scripts.js";
import { when } from "../../../core/template-utils.js";
import type { SqlDatabase } from "../../database/databases.js";
import { SQL_SERVER_PARSER } from "../../database/sql-orm-base.js";
import { PAGINATION_DIR } from "../../database/templates/pagination.templates.js";
import { TYPEORM_DIR, typeormDrivers } from "./typeorm.templates.js";

export const TYPEORM_EXTENSIONS = ["migrations", "seeds", "transactions", "list-pagination", "snake-naming"] as const;
export type TypeOrmExtension = (typeof TYPEORM_EXTENSIONS)[number];

export const SEEDS_DIR = `${TYPEORM_DIR}/seeds`;
export const MIGRATIONS_DIR = `${TYPEORM_DIR}/migrations`;

/** What the TypeORM CLI loads: the built data source, with the variables of .env */
const TYPEORM_CLI = "node --env-file=.env ./node_modules/typeorm/cli.js";
const DATA_SOURCE = "-d dist/database/typeorm/data-source.js";

export const migrationScripts: DatabaseScript[] = [
	{
		orm: "typeorm",
		action: "migration:generate",
		command: `nest build && ${TYPEORM_CLI} migration:generate ${DATA_SOURCE} ${MIGRATIONS_DIR}/Migration`
	},
	{ orm: "typeorm", action: "migrate", command: `nest build && ${TYPEORM_CLI} migration:run ${DATA_SOURCE}` },
	{
		orm: "typeorm",
		action: "migration:revert",
		command: `nest build && ${TYPEORM_CLI} migration:revert ${DATA_SOURCE}`
	}
];

export const seedScript: DatabaseScript = {
	orm: "typeorm",
	action: "seed",
	command: "nest build && node --env-file=.env dist/database/typeorm/seeds/run-seeders.js"
};

export interface TypeOrmExtensionSettings {
	database: SqlDatabase;
	urlVariable: string;
	extensions: readonly TypeOrmExtension[];
	/** The context module already opens a context for every request */
	requestContext: boolean;
}

const has = ({ extensions }: TypeOrmExtensionSettings, extension: TypeOrmExtension) => extensions.includes(extension);

function dataSourceTemplate(settings: TypeOrmExtensionSettings): GeneratedFile {
	const snake = has(settings, "snake-naming");
	return {
		name: "data-source.ts",
		path: TYPEORM_DIR,
		content: `
import { join } from "node:path";
import { DataSource } from "typeorm";
${snake ? 'import { SnakeNamingStrategy } from "./snake-naming.strategy";\n' : ""}${settings.database === "sqlserver" ? SQL_SERVER_PARSER : ""}
/** The data source of the TypeORM CLI (the migration scripts): the entities and migrations of the build */
export default new DataSource({
  ${typeormDrivers[settings.database].connection(`(process.env.${settings.urlVariable} ?? "")`)},
  entities: [join(__dirname, "..", "..", "**", "*.entity.js")],
  migrations: [join(__dirname, "migrations", "*.js")]${snake ? ",\n  namingStrategy: new SnakeNamingStrategy()" : ""}
});
`.trim()
	};
}

const snakeNamingTemplate: GeneratedFile = {
	name: "snake-naming.strategy.ts",
	path: TYPEORM_DIR,
	content: `
import { DefaultNamingStrategy, type NamingStrategyInterface } from "typeorm";

const snakeCase = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .replace(/[.\\s-]+/g, "_")
    .toLowerCase();

/** Tables and columns in snake_case (createdAt becomes created_at); names given in the decorators are kept */
export class SnakeNamingStrategy extends DefaultNamingStrategy implements NamingStrategyInterface {
  public override tableName(targetName: string, userSpecifiedName: string | undefined): string {
    return userSpecifiedName ?? snakeCase(targetName);
  }

  public override columnName(propertyName: string, customName: string | undefined, embeddedPrefixes: string[]): string {
    return snakeCase([...embeddedPrefixes, ""].join("_")) + (customName ?? snakeCase(propertyName));
  }

  public override relationName(propertyName: string): string {
    return snakeCase(propertyName);
  }

  public override joinColumnName(relationName: string, referencedColumnName: string): string {
    return snakeCase(\`\${relationName}_\${referencedColumnName}\`);
  }

  public override joinTableName(firstTableName: string, secondTableName: string, firstPropertyName: string): string {
    return snakeCase(\`\${firstTableName}_\${firstPropertyName}_\${secondTableName}\`);
  }

  public override joinTableColumnName(tableName: string, propertyName: string, columnName?: string): string {
    return snakeCase(\`\${tableName}_\${columnName ?? propertyName}\`);
  }
}
`.trim()
};

const transactionsTemplate = (requestContext: boolean): GeneratedFile => ({
	name: "transactions.ts",
	path: TYPEORM_DIR,
	content: `
import { ClsPluginTransactional } from "@nestjs-cls/transactional";
import { TransactionalAdapterTypeOrm } from "@nestjs-cls/transactional-adapter-typeorm";
import { getDataSourceToken } from "@nestjs/typeorm";
import { ClsModule } from "nestjs-cls";

${
	requestContext
		? `/** The transaction travels in the request context, opened by ContextModule */
export const TransactionsModule = ClsModule.registerPlugins([
  new ClsPluginTransactional({
    adapter: new TransactionalAdapterTypeOrm({ dataSourceToken: getDataSourceToken() })
  })
]);`
		: `/** The request context that carries the transaction: opened by an interceptor on every request */
export const TransactionsModule = ClsModule.forRoot({
  global: true,
  interceptor: { mount: true },
  plugins: [
    new ClsPluginTransactional({
      adapter: new TransactionalAdapterTypeOrm({ dataSourceToken: getDataSourceToken() })
    })
  ]
});`
}
`.trim()
});

/** Added to the pagination files of the project: a page of a repository in one call */
export const paginateTemplate: GeneratedFile = {
	name: "paginate.ts",
	path: PAGINATION_DIR,
	content: `
import type { FindManyOptions, ObjectLiteral, Repository } from "typeorm";
import type { PageQueryDto } from "./page-query.dto";
import { type Paginated, toPage } from "./paginated";

/** One page of the rows that match options; give it an order, or pages may overlap */
export async function paginate<T extends ObjectLiteral>(
  repository: Repository<T>,
  query: PageQueryDto,
  options: FindManyOptions<T> = {}
): Promise<Paginated<T>> {
  const { page, pageSize } = query;
  const [items, total] = await repository.findAndCount({ ...options, skip: (page - 1) * pageSize, take: pageSize });
  return toPage(items, total, query);
}
`.trim()
};

const seedsFiles: GeneratedFile[] = [
	{
		name: "seeder.ts",
		path: SEEDS_DIR,
		content: `
import type { DataSource } from "typeorm";

/** Fills tables with data; it runs again on every seed command, so insert only what is missing */
export interface Seeder {
  run(dataSource: DataSource): Promise<void>;
}
`.trim()
	},
	{
		name: "index.ts",
		path: SEEDS_DIR,
		content: `
import type { Seeder } from "./seeder";

/** Run in this order by the seed command */
export const SEEDERS: Seeder[] = [];
`.trim()
	},
	{
		name: "run-seeders.ts",
		path: SEEDS_DIR,
		content: `
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DataSource } from "typeorm";
import { AppModule } from "../../../app/app.module";
import { SEEDERS } from "./index";

/** Boots the application without HTTP, so the schema is migrated and the configuration validated, then seeds */
async function runSeeders(): Promise<void> {
  const logger = new Logger("Seed");
  // Quiet while the modules start, then the seeders' own lines
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
  Logger.overrideLogger(["log", "error", "warn"]);
  try {
    const dataSource = app.get(DataSource);
    for (const seeder of SEEDERS) {
      await seeder.run(dataSource);
      logger.log(\`\${seeder.constructor.name} done\`);
    }
  } finally {
    await app.close();
  }
}

void runSeeders();
`.trim()
	}
];

export function typeormExtensionFiles(settings: TypeOrmExtensionSettings): GeneratedFile[] {
	return [
		...when(has(settings, "migrations"), dataSourceTemplate(settings)),
		...when(has(settings, "snake-naming"), snakeNamingTemplate),
		...when(has(settings, "transactions"), transactionsTemplate(settings.requestContext)),
		...when(has(settings, "seeds"), ...seedsFiles)
	];
}
