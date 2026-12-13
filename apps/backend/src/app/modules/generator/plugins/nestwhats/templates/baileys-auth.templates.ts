import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { SqlDatabase } from "../../database/databases.js";
import type { PrismaState } from "../../prisma/index.js";

export const BAILEYS_AUTH_STORES = ["files", "prisma", "typeorm", "sequelize", "mongoose"] as const;
export type BaileysAuthStore = (typeof BAILEYS_AUTH_STORES)[number];

/** Database module that keeps the sessions of Baileys, with what its table needs */
export type BaileysSessionDatabase =
	| { kind: "prisma"; module: PrismaState["module"] }
	| { kind: "typeorm" | "sequelize"; database: SqlDatabase }
	| { kind: "mongoose" };

/** Long keys of a text column, and values far larger than the default `String` of MySQL and SQL Server */
const prismaColumns: Record<SqlDatabase, { key: (length: number) => string; value: string }> = {
	postgres: { key: (length) => ` @db.VarChar(${length})`, value: " @db.Text" },
	mysql: { key: (length) => ` @db.VarChar(${length})`, value: " @db.LongText" },
	mariadb: { key: (length) => ` @db.VarChar(${length})`, value: " @db.LongText" },
	sqlserver: { key: (length) => ` @db.VarChar(${length})`, value: " @db.NVarChar(Max)" },
	sqlite: { key: () => "", value: "" }
};

export function baileysAuthModel(database: SqlDatabase): string {
	const { key, value } = prismaColumns[database];
	return `
/// Credentials and keys of the WhatsApp sessions of Baileys, one row per key
model BaileysAuth {
  sessionId String${key(100)}
  type      String${key(50)}
  id        String${key(255)}
  value     String${value}

  @@id([sessionId, type, id])
  @@map("baileys_auth")
}
`;
}

/** How the NestWhats module receives the database client and builds the store from it */
export interface BaileysStoreInjection {
	imports: string;
	async: string;
	parameter: string;
	store: string;
}

export function baileysStoreInjection(session: BaileysSessionDatabase): BaileysStoreInjection {
	const store = 'import { baileysAuthStore } from "./baileys-auth.store";';
	switch (session.kind) {
		case "prisma":
			return session.module === "prisma-standalone"
				? {
						imports: `import { PrismaModule } from "@/database/prisma/prisma.module";\nimport { PrismaService } from "@/database/prisma/prisma.service";\n${store}`,
						async: "imports: [PrismaModule],\n      inject: [PrismaService],",
						parameter: "prisma: PrismaService",
						store: "baileysAuthStore(prisma)"
					}
				: {
						imports: `import type { CustomPrismaService } from "nestjs-prisma";\nimport { PRISMA_SERVICE } from "@/database/prisma/prisma.constants";\nimport type { PrismaClientType } from "@/database/prisma/prisma.extension";\n${store}`,
						async: "inject: [PRISMA_SERVICE],",
						parameter: "{ client: prisma }: CustomPrismaService<PrismaClientType>",
						store: "baileysAuthStore(prisma)"
					};
		case "typeorm":
			return {
				imports: `import { getRepositoryToken, TypeOrmModule } from "@nestjs/typeorm";\nimport type { Repository } from "typeorm";\nimport { BaileysAuth } from "./baileys-auth.entity";\n${store}`,
				async: "imports: [TypeOrmModule.forFeature([BaileysAuth])],\n      inject: [getRepositoryToken(BaileysAuth)],",
				parameter: "auth: Repository<BaileysAuth>",
				store: "baileysAuthStore(auth)"
			};
		case "sequelize":
			return {
				imports: `import { getConnectionToken } from "@nestjs/sequelize";\nimport type { Sequelize } from "sequelize-typescript";\n${store}`,
				async: "inject: [getConnectionToken()],",
				parameter: "sequelize: Sequelize",
				store: "baileysAuthStore(sequelize)"
			};
		case "mongoose":
			return {
				imports: `import { getConnectionToken } from "@nestjs/mongoose";\nimport type { Connection } from "mongoose";\n${store}`,
				async: "inject: [getConnectionToken()],",
				parameter: "connection: Connection",
				store: "baileysAuthStore(connection)"
			};
	}
}

/** The part of the store that does not depend on the database */
const backend = `
/** Not a key type of Baileys, so the credentials never collide with the keys */
const CREDS = "creds";

interface AuthRow {
  id: string;
  value: string;
}

/** The rows of one session, in whatever database keeps them */
interface AuthTable {
  find(sessionId: string, type: string, ids?: string[]): Promise<AuthRow[]>;
  /** In one transaction: Baileys writes sessions and identity keys together */
  save(sessionId: string, changes: AuthRecordChange[]): Promise<void>;
  /** Every row of the session, or all but the credentials */
  remove(sessionId: string, keepCreds: boolean): Promise<void>;
}

/** One session of Baileys; NestWhats does the serialization */
class TableBaileysAuthBackend implements AuthRecordBackend {
  public constructor(
    private readonly table: AuthTable,
    private readonly sessionId: string
  ) {}

  public async readCreds(): Promise<string | undefined> {
    const [creds] = await this.table.find(this.sessionId, CREDS, [CREDS]);
    return creds?.value;
  }

  public async writeCreds(value: string): Promise<void> {
    await this.table.save(this.sessionId, [{ type: CREDS as AuthRecordType, id: CREDS, value }]);
  }

  public async read(type: AuthRecordType, ids: string[]): Promise<Map<string, string>> {
    const rows = await this.table.find(this.sessionId, type, ids);
    return new Map(rows.map((row) => [row.id, row.value]));
  }

  public async write(changes: AuthRecordChange[]): Promise<void> {
    if (changes.length > 0) await this.table.save(this.sessionId, changes);
  }

  public async *entries(type: AuthRecordType): AsyncIterable<readonly [string, string]> {
    for (const row of await this.table.find(this.sessionId, type)) yield [row.id, row.value] as const;
  }

  public async *ids(type: AuthRecordType): AsyncIterable<string> {
    for (const row of await this.table.find(this.sessionId, type)) yield row.id;
  }

  public async clear(): Promise<void> {
    await this.table.remove(this.sessionId, true);
  }
}

/** Keeps the sessions in the database of the project: safe across restarts, containers and replicas */
function tableAuthStore(kind: string, table: AuthTable): BaileysAuthStore {
  return createAuthStore({
    kind,
    backend: (sessionId) => new TableBaileysAuthBackend(table, sessionId),
    remove: (sessionId) => table.remove(sessionId, false)
  });
}
`;

const baileysImports = `import {
  type AuthRecordBackend,
  type AuthRecordChange,
  type AuthRecordType,
  type BaileysAuthStore,
  createAuthStore
} from "@nestwhats/platform-baileys";`;

function prismaTable(module: PrismaState["module"]): { imports: string; table: string } {
	const client =
		module === "nestjs-prisma"
			? { path: "prisma.extension", type: "PrismaClientType" }
			: { path: "prisma.service", type: "PrismaService" };
	return {
		imports: `import type { ${client.type} } from "@/database/prisma/${client.path}";`,
		table: `
export function baileysAuthStore(prisma: ${client.type}): BaileysAuthStore {
  return tableAuthStore("prisma", {
    find: (sessionId, type, ids) =>
      prisma.baileysAuth.findMany({
        where: { sessionId, type, ...(ids ? { id: { in: ids } } : {}) },
        select: { id: true, value: true }
      }),
    save: async (sessionId, changes) => {
      await prisma.$transaction(
        changes.map(({ type, id, value }) =>
          value === null
            ? prisma.baileysAuth.deleteMany({ where: { sessionId, type, id } })
            : prisma.baileysAuth.upsert({
                where: { sessionId_type_id: { sessionId, type, id } },
                create: { sessionId, type, id, value },
                update: { value }
              })
        )
      );
    },
    remove: async (sessionId, keepCreds) => {
      await prisma.baileysAuth.deleteMany({ where: { sessionId, ...(keepCreds ? { type: { not: CREDS } } : {}) } });
    }
  });
}`
	};
}

const typeormTable = {
	imports: 'import { In, Not, type Repository } from "typeorm";\nimport { BaileysAuth } from "./baileys-auth.entity";',
	table: `
export function baileysAuthStore(auth: Repository<BaileysAuth>): BaileysAuthStore {
  return tableAuthStore("typeorm", {
    find: (sessionId, type, ids) =>
      auth.find({ where: { sessionId, type, ...(ids ? { id: In(ids) } : {}) }, select: { id: true, value: true } }),
    save: (sessionId, changes) =>
      auth.manager.transaction(async (manager) => {
        for (const { type, id, value } of changes) {
          if (value === null) await manager.delete(BaileysAuth, { sessionId, type, id });
          else await manager.upsert(BaileysAuth, { sessionId, type, id, value }, ["sessionId", "type", "id"]);
        }
      }),
    remove: async (sessionId, keepCreds) => {
      await auth.delete({ sessionId, ...(keepCreds ? { type: Not(CREDS) } : {}) });
    }
  });
}`
};

const sequelizeTable = (database: SqlDatabase) => ({
	imports:
		'import { DataTypes, type Model, Op } from "sequelize";\nimport type { Sequelize } from "sequelize-typescript";',
	table: `
interface AuthRecord extends AuthRow {
  sessionId: string;
  type: string;
}

export function baileysAuthStore(sequelize: Sequelize): BaileysAuthStore {
  const auth = sequelize.define<Model<AuthRecord>>(
    "BaileysAuth",
    {
      sessionId: { type: DataTypes.STRING(100), primaryKey: true },
      type: { type: DataTypes.STRING(50), primaryKey: true },
      id: { type: DataTypes.STRING(255), primaryKey: true },
      value: { type: ${database === "mysql" || database === "mariadb" ? 'DataTypes.TEXT("long")' : "DataTypes.TEXT"}, allowNull: false }
    },
    { tableName: "baileys_auth", timestamps: false }
  );
  // Defined after the models of SequelizeModule were synchronized, so it creates its own table
  const ready = auth.sync();

  return tableAuthStore("sequelize", {
    find: async (sessionId, type, ids) => {
      await ready;
      const rows = await auth.findAll({
        where: { sessionId, type, ...(ids ? { id: ids } : {}) },
        attributes: ["id", "value"],
        raw: true
      });
      return rows as unknown as AuthRow[];
    },
    save: async (sessionId, changes) => {
      await ready;
      await sequelize.transaction(async (transaction) => {
        for (const { type, id, value } of changes) {
          if (value === null) await auth.destroy({ where: { sessionId, type, id }, transaction });
          else await auth.upsert({ sessionId, type, id, value }, { transaction });
        }
      });
    },
    remove: async (sessionId, keepCreds) => {
      await ready;
      await auth.destroy({ where: { sessionId, ...(keepCreds ? { type: { [Op.ne]: CREDS } } : {}) } });
    }
  });
}`
});

const mongooseTable = {
	imports: 'import { type Connection, Schema } from "mongoose";',
	table: `
interface AuthRecord extends AuthRow {
  sessionId: string;
  type: string;
}

// "id" is a key of Baileys here, not the virtual Mongoose adds by default
const authSchema = new Schema<AuthRecord>(
  {
    sessionId: { type: String, required: true },
    type: { type: String, required: true },
    id: { type: String, required: true },
    value: { type: String, required: true }
  },
  { collection: "baileys_auth", versionKey: false, id: false }
);
authSchema.index({ sessionId: 1, type: 1, id: 1 }, { unique: true });

export function baileysAuthStore(connection: Connection): BaileysAuthStore {
  const auth = connection.model<AuthRecord>("BaileysAuth", authSchema);

  return tableAuthStore("mongoose", {
    find: (sessionId, type, ids) =>
      auth
        .find({ sessionId, type, ...(ids ? { id: { $in: ids } } : {}) }, { _id: 0, id: 1, value: 1 })
        .lean<AuthRow[]>()
        .exec(),
    // One ordered batch: a single server has no transactions
    save: async (sessionId, changes) => {
      await auth.bulkWrite(
        changes.map(({ type, id, value }) =>
          value === null
            ? { deleteOne: { filter: { sessionId, type, id } } }
            : { updateOne: { filter: { sessionId, type, id }, update: { $set: { value } }, upsert: true } }
        )
      );
    },
    remove: async (sessionId, keepCreds) => {
      await auth.deleteMany({ sessionId, ...(keepCreds ? { type: { $ne: CREDS } } : {}) });
    }
  });
}`
};

/** Type of the values: far larger than the default text column of MySQL, and `text` is deprecated on SQL Server */
const typeormValueColumn: Record<SqlDatabase, string> = {
	postgres: 'type: "text"',
	mysql: 'type: "longtext"',
	mariadb: 'type: "longtext"',
	sqlserver: 'type: "nvarchar", length: "MAX"',
	sqlite: 'type: "text"'
};

/** Production runs no synchronize, so the table also comes in a migration, which runs on startup */
function typeormMigration(database: SqlDatabase): GeneratedFile {
	return {
		name: "1765584000000-BaileysAuth.ts",
		path: "src/database/typeorm/migrations",
		content: `
import { type MigrationInterface, type QueryRunner, Table } from "typeorm";

/** Table of the WhatsApp sessions of Baileys; createTable writes the SQL of each database */
export class BaileysAuth1765584000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: "baileys_auth",
        columns: [
          { name: "sessionId", type: "varchar", length: "100", isPrimary: true },
          { name: "type", type: "varchar", length: "50", isPrimary: true },
          { name: "id", type: "varchar", length: "255", isPrimary: true },
          { name: "value", ${typeormValueColumn[database]} }
        ]
      }),
      true
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("baileys_auth", true);
  }
}
`.trim()
	};
}

/** TypeORM entities need a class; synchronize creates the table outside production */
function typeormEntity(database: SqlDatabase): GeneratedFile {
	return {
		name: "baileys-auth.entity.ts",
		path: "src/modules/nestwhats",
		content: `
import { Column, Entity, PrimaryColumn } from "typeorm";

/** Credentials and keys of the WhatsApp sessions of Baileys, one row per key */
@Entity("baileys_auth")
export class BaileysAuth {
  @PrimaryColumn({ type: "varchar", length: 100 })
  sessionId!: string;

  @PrimaryColumn({ type: "varchar", length: 50 })
  type!: string;

  @PrimaryColumn({ type: "varchar", length: 255 })
  id!: string;

  @Column({ ${typeormValueColumn[database]} })
  value!: string;
}
`.trim()
	};
}

export function baileysAuthStoreFiles(session: BaileysSessionDatabase): GeneratedFile[] {
	const { imports, table } =
		session.kind === "prisma"
			? prismaTable(session.module)
			: session.kind === "typeorm"
				? typeormTable
				: session.kind === "sequelize"
					? sequelizeTable(session.database)
					: mongooseTable;
	const store: GeneratedFile = {
		name: "baileys-auth.store.ts",
		path: "src/modules/nestwhats",
		content: `${baileysImports}\n${imports}\n${backend}${table}\n`.trim()
	};
	return session.kind === "typeorm"
		? [store, typeormEntity(session.database), typeormMigration(session.database)]
		: [store];
}
