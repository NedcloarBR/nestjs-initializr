import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { SqlDatabase } from "../../database/databases.js";
import { MIGRATIONS_DIR } from "./typeorm-extensions.templates.js";

/** An official package whose stores (built on @nestjs/store-kit) run through the TypeORM connection */
export interface StoreKitPackage {
	name: string;
	/** Registry the store registers itself in */
	storage: string;
	postgresStore: string;
	/** Also serves MariaDB, where the package supports it */
	mysqlStore: string;
}

const storeOf = (kit: StoreKitPackage, database: SqlDatabase | undefined) =>
	database === "postgres"
		? { store: kit.postgresStore, entry: `${kit.name}/postgres` }
		: { store: kit.mysqlStore, entry: `${kit.name}/mysql` };

/** Imports and provider of the store, for the module that registers the package */
export function storeKitProvider(kit: StoreKitPackage, database: SqlDatabase | undefined) {
	const { store, entry } = storeOf(kit, database);
	return {
		imports: [`import { fromTypeOrm, ${store} } from "${entry}";`, 'import { DataSource } from "typeorm";'],
		provider: `{
      provide: ${store},
      inject: [DataSource, ${kit.storage}],
      // The migration in src/database/typeorm/migrations creates its tables
      useFactory: (dataSource: DataSource, storage: ${kit.storage}) =>
        new ${store}({ executor: fromTypeOrm(dataSource), migrate: false }, storage)
    }`
	};
}

export function storeKitMigration(
	kit: StoreKitPackage,
	database: SqlDatabase | undefined,
	{ name, timestamp }: { name: string; timestamp: string }
): GeneratedFile {
	const { store, entry } = storeOf(kit, database);
	// MySQL runs one statement per call
	const up =
		database === "postgres"
			? `await queryRunner.query(${store}.migrationSql());`
			: `for (const statement of ${store}.migrationStatements()) await queryRunner.query(statement);`;
	return {
		name: `${timestamp}-${name}.ts`,
		path: MIGRATIONS_DIR,
		content: `
import { ${store} } from "${entry}";
import type { MigrationInterface, QueryRunner } from "typeorm";

/** After an update of ${kit.name} that changes its tables, add another migration like this one */
export class ${name}${timestamp} implements MigrationInterface {
  public name = "${name}${timestamp}";

  public async up(queryRunner: QueryRunner): Promise<void> {
    ${up}
  }

  public async down(): Promise<void> {
    // The package has no down migrations: its tables only ever gain columns and indexes
  }
}
`.trim()
	};
}
