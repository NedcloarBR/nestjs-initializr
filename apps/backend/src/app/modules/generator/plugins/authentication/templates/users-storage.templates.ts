import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import type { SqlDatabase } from "../../database/databases.js";
import type { DataOrm } from "../../database/project-tables.js";
import { type ModuleParts, NO_PARTS } from "../../database/templates/module-parts.js";
import {
	type DrizzleDatabase,
	drizzleColumn,
	drizzleDialects,
	drizzleTableImports
} from "../../drizzle/templates/index.js";
import { prismaClients } from "../../prisma/templates/index.js";
import { MIGRATIONS_DIR } from "../../typeorm/templates/index.js";
import { AUTH_DIR } from "./redis-stores.templates.js";

/** How the repository of the users reaches their table */
export interface UsersStorage {
	importLines: string[];
	/** Constructor, and what it needs */
	members: string;
	/** Expressions: both queries give the row, or nothing */
	insert: string;
	findById: string;
	findByEmail: string;
	updatePasswordHash: string;
	/** SQL columns hold the roles as text: "user,admin" */
	rolesAsText: boolean;
	/** What AuthModule imports to reach the table */
	module: ModuleParts;
	files: GeneratedFile[];
}

const ROLES_COMMENT = '/** Separated by commas: "user,admin" */';

const memoryStorage: UsersStorage = {
	importLines: [],
	members: "private readonly rows = new Map<string, UserRow>();",
	insert: "this.rows.set(row.id, row)",
	findById: "this.rows.get(id)",
	findByEmail: "[...this.rows.values()].find((row) => row.email === normalized)",
	updatePasswordHash: `const row = this.rows.get(id);
    if (row) row.passwordHash = passwordHash;`,
	rolesAsText: false,
	module: NO_PARTS,
	files: []
};

const typeormStorage = (roles: boolean): UsersStorage => ({
	importLines: [
		'import { InjectRepository } from "@nestjs/typeorm";',
		'import { Repository } from "typeorm";',
		'import { UserAccount } from "./user-account.entity";'
	],
	members: "public constructor(@InjectRepository(UserAccount) private readonly accounts: Repository<UserAccount>) {}",
	insert: "await this.accounts.insert(row)",
	findById: "await this.accounts.findOneBy({ id })",
	findByEmail: "this.accounts.findOneBy({ email: normalized })",
	updatePasswordHash: "await this.accounts.update({ id }, { passwordHash });",
	rolesAsText: true,
	module: {
		importLines: [
			'import { TypeOrmModule } from "@nestjs/typeorm";',
			'import { UserAccount } from "./user-account.entity";'
		],
		imports: ["TypeOrmModule.forFeature([UserAccount])"]
	},
	files: [
		{
			name: "user-account.entity.ts",
			path: AUTH_DIR,
			content: `
import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

/** The row of a user, which stays inside UsersRepository: what the rest of the project sees is a User */
@Entity("users")
export class UserAccount {
  @PrimaryColumn({ type: "varchar", length: 36 })
  public id!: string;

  @Index("users_email_idx", { unique: true })
  @Column({ type: "varchar", length: 254 })
  public email!: string;

  @Column({ name: "password_hash", type: "varchar", length: 255 })
  public passwordHash!: string;
${roles ? `\n  ${ROLES_COMMENT}\n  @Column({ type: "varchar", length: 100 })\n  public roles!: string;\n` : ""}
  @CreateDateColumn({ name: "created_at" })
  public createdAt!: Date;
}
`.trim()
		},
		{
			name: "1790000000009-Users.ts",
			path: MIGRATIONS_DIR,
			content: `
import { type MigrationInterface, type QueryRunner, Table } from "typeorm";

export class Users1790000000009 implements MigrationInterface {
  public name = "Users1790000000009";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const { mappedDataTypes: types } = queryRunner.connection.driver;
    await queryRunner.createTable(
      new Table({
        name: "users",
        columns: [
          { name: "id", type: "varchar", length: "36", isPrimary: true },
          { name: "email", type: "varchar", length: "254" },
          { name: "password_hash", type: "varchar", length: "255" },${roles ? '\n          { name: "roles", type: "varchar", length: "100" },' : ""}
          {
            name: "created_at",
            type: String(types.createDate),
            precision: types.createDatePrecision,
            default: types.createDateDefault
          }
        ],
        indices: [{ name: "users_email_idx", columnNames: ["email"], isUnique: true }]
      }),
      true
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("users");
  }
}
`.trim()
		}
	]
});

function drizzleStorage(roles: boolean, database: DrizzleDatabase): UsersStorage {
	const { table, text, date } = drizzleDialects[database];
	return {
		importLines: [
			'import { InjectDrizzle } from "@nestjs/drizzle";',
			'import { eq } from "drizzle-orm";',
			'import type { Database } from "@/database/drizzle/database";',
			'import { users } from "./users.schema";'
		],
		members: "public constructor(@InjectDrizzle() private readonly db: Database) {}",
		insert: "await this.db.insert(users).values(row)",
		findById: "await this.db.query.users.findFirst({ where: eq(users.id, id) })",
		findByEmail: "this.db.query.users.findFirst({ where: eq(users.email, normalized) })",
		updatePasswordHash: "await this.db.update(users).set({ passwordHash }).where(eq(users.id, id));",
		rolesAsText: true,
		module: NO_PARTS,
		files: [
			{
				name: "users.schema.ts",
				path: AUTH_DIR,
				content: `
import { ${drizzleTableImports(database, { integers: false })}, uniqueIndex } from "${drizzleDialects[database].entry}";

/** The rows stay inside UsersRepository: what the rest of the project sees is a User */
export const users = ${table}(
  "users",
  {
    id: ${drizzleColumn("id", text("36"))}.primaryKey(),
    email: ${drizzleColumn("email", text("254"))}.notNull(),
    passwordHash: ${drizzleColumn("password_hash", text("255"))}.notNull(),${
			roles ? `\n    ${ROLES_COMMENT}\n    roles: ${drizzleColumn("roles", text("100"))}.notNull(),` : ""
		}
    createdAt: ${drizzleColumn("created_at", date)}.notNull()
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)]
);
`.trim()
			}
		]
	};
}

function prismaStorage(orm: "prisma-standalone" | "nestjs-prisma"): UsersStorage {
	const { imports, members, parts } = prismaClients[orm];
	return {
		importLines: imports,
		members,
		insert: "await this.prisma.user.create({ data: row })",
		findById: "await this.prisma.user.findUnique({ where: { id } })",
		findByEmail: "this.prisma.user.findUnique({ where: { email: normalized } })",
		updatePasswordHash: "await this.prisma.user.updateMany({ where: { id }, data: { passwordHash } });",
		rolesAsText: true,
		module: parts,
		files: []
	};
}

/** Model of schema.prisma, with the lengths of the other ORMs */
export function prismaUserModel(database: SqlDatabase, roles: boolean): string {
	const varchar = (length: number) => (database === "sqlite" ? "" : ` @db.VarChar(${length})`);
	return `
model User {
  id           String   @id${varchar(36)}
  email        String   @unique${varchar(254)}
  passwordHash String   @map("password_hash")${varchar(255)}${
		roles ? `\n  /// Separated by commas: "user,admin"\n  roles        String${varchar(100)}` : ""
	}
  createdAt    DateTime @map("created_at")

  @@map("users")
}
`;
}

const sequelizeStorage = (roles: boolean): UsersStorage => ({
	importLines: ['import { InjectModel } from "@nestjs/sequelize";', 'import { UserModel } from "./user.model";'],
	members: "public constructor(@InjectModel(UserModel) private readonly accounts: typeof UserModel) {}",
	insert: "await this.accounts.create(row)",
	findById: "await this.accounts.findByPk(id)",
	findByEmail: "this.accounts.findOne({ where: { email: normalized } })",
	updatePasswordHash: "await this.accounts.update({ passwordHash }, { where: { id } });",
	rolesAsText: true,
	module: {
		importLines: ['import { SequelizeModule } from "@nestjs/sequelize";', 'import { UserModel } from "./user.model";'],
		imports: ["SequelizeModule.forFeature([UserModel])"]
	},
	files: [
		{
			name: "user.model.ts",
			path: AUTH_DIR,
			content: `
import { Column, DataType, Index, Model, PrimaryKey, Table } from "sequelize-typescript";

interface UserAttributes {
  id: string;
  email: string;
  passwordHash: string;${roles ? `\n  ${ROLES_COMMENT}\n  roles: string;` : ""}
  createdAt: Date;
}

/** The rows stay inside UsersRepository: what the rest of the project sees is a User */
@Table({ tableName: "users", underscored: true, timestamps: false })
export class UserModel extends Model<UserAttributes, UserAttributes> {
  @PrimaryKey
  @Column(DataType.STRING(36))
  public declare id: string;

  @Index({ name: "users_email_idx", unique: true })
  @Column({ type: DataType.STRING(254), allowNull: false })
  public declare email: string;

  @Column({ type: DataType.STRING(255), allowNull: false })
  public declare passwordHash: string;
${roles ? "\n  @Column({ type: DataType.STRING(100), allowNull: false })\n  public declare roles: string;\n" : ""}
  @Column({ type: DataType.DATE, allowNull: false })
  public declare createdAt: Date;
}
`.trim()
		}
	]
});

const mongooseStorage = (roles: boolean): UsersStorage => ({
	importLines: [
		'import { InjectModel } from "@nestjs/mongoose";',
		'import type * as mongoose from "mongoose";',
		'import { UserDocument } from "./user.schema";'
	],
	members:
		"public constructor(@InjectModel(UserDocument.name) private readonly accounts: mongoose.Model<UserDocument>) {}",
	insert: "await this.accounts.create({ ...row, _id: row.id })",
	findById: "await this.accounts.findById(id)",
	findByEmail: "this.accounts.findOne({ email: normalized })",
	updatePasswordHash: "await this.accounts.updateOne({ _id: id }, { passwordHash });",
	rolesAsText: false,
	module: {
		importLines: [
			'import { MongooseModule } from "@nestjs/mongoose";',
			'import { UserDocument, UserSchema } from "./user.schema";'
		],
		imports: ["MongooseModule.forFeature([{ name: UserDocument.name, schema: UserSchema }])"]
	},
	files: [
		{
			name: "user.schema.ts",
			path: AUTH_DIR,
			content: `
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
${roles ? 'import type { Role } from "./user.entity";\n' : ""}
/** The documents stay inside UsersRepository: what the rest of the project sees is a User */
@Schema({ collection: "users", versionKey: false })
export class UserDocument {
  @Prop({ type: String, required: true })
  public _id!: string;

  /** Mongoose gives _id back as id too */
  public id!: string;

  @Prop({ type: String, required: true, unique: true })
  public email!: string;

  @Prop({ type: String, required: true })
  public passwordHash!: string;
${roles ? "\n  @Prop({ type: [String], required: true })\n  public roles!: Role[];\n" : ""}
  @Prop({ type: Date, required: true })
  public createdAt!: Date;
}

export const UserSchema = SchemaFactory.createForClass(UserDocument);
`.trim()
		}
	]
});

export function usersStorage(orm: DataOrm, database: SqlDatabase | undefined, roles: boolean): UsersStorage {
	switch (orm) {
		case "typeorm":
			return typeormStorage(roles);
		case "drizzle":
			return drizzleStorage(roles, database as DrizzleDatabase);
		case "prisma-standalone":
		case "nestjs-prisma":
			return prismaStorage(orm);
		case "sequelize":
			return sequelizeStorage(roles);
		case "mongoose":
			return mongooseStorage(roles);
		case "memory":
			return memoryStorage;
	}
}

const ADMIN_EMAILS = `
/** Who becomes an admin on sign-up: a comma-separated list of emails */
const ADMIN_EMAILS = new Set((process.env.ADMIN_EMAILS ?? "").split(",").map((email) => normalize(email)).filter(Boolean));
`;

function mappers(roles: boolean, rolesAsText: boolean): string {
	if (!roles) return "const toUser = ({ id, email }: UserRow): User => ({ id, email });";
	const read = rolesAsText ? 'roles.split(",") as Role[]' : "[...roles]";
	return `function rolesFor(email: string): Role[] {
  return ADMIN_EMAILS.has(normalize(email)) ? ["user", "admin"] : ["user"];
}

const toUser = ({ id, email, roles }: UserRow): User => ({ id, email, roles: ${read} });`;
}

/** `transactional` is for TypeORM, the one ORM whose transactions the outbox joins */
export function usersRepositoryTemplate(roles: boolean, storage: UsersStorage, transactional: boolean): GeneratedFile {
	const { importLines, members, insert, findById, findByEmail, updatePasswordHash, rolesAsText } = storage;
	const inMemory = storage === memoryStorage;
	const within = transactional
		? `

  /** The same repository, inside a transaction: \`within(manager).create(...)\` */
  public within(manager: EntityManager): UsersRepository {
    return new UsersRepository(manager.getRepository(UserAccount));
  }`
		: "";
	const saved = rolesAsText ? 'roles: roles.join(","), ' : "roles: [...roles], ";
	const common = members.includes("@Inject(") ? "Inject, Injectable" : "Injectable";
	return {
		name: "users.repository.ts",
		path: AUTH_DIR,
		content: `
import { randomUUID } from "node:crypto";
import { ${common} } from "@nestjs/common";
${importLines.map((line) => `${transactional ? line.replace("{ Repository }", "{ type EntityManager, Repository }") : line}\n`).join("")}import type { ${roles ? "Role, " : ""}User } from "./user.entity";

interface UserRow {
  id: string;
  email: string;
  passwordHash: string;${roles ? `\n  ${rolesAsText ? `${ROLES_COMMENT}\n  roles: string` : "roles: Role[]"};` : ""}
}
${roles ? ADMIN_EMAILS : ""}
/**
 * ${inMemory ? "Users are lost on restart: without a database in the project, this stands in for one" : "The users, in the database of the project"}. Only User objects leave this class, so
 * password hashes never reach a response or a log
 */
@Injectable()
export class UsersRepository {
  ${members}${within}

  public async create(email: string, passwordHash: string${roles ? ", roles: Role[] = rolesFor(email)" : ""}): Promise<User> {
    const row = { id: randomUUID(), email: normalize(email), passwordHash, ${roles ? saved : ""}createdAt: new Date() };
    ${insert};
    return toUser(row);
  }

  public async findById(id: string): Promise<User | null> {
    const row = ${findById};
    return row ? toUser(row) : null;
  }

  public async findByEmail(email: string): Promise<User | null> {
    const row = await this.findRow(email);
    return row ? toUser(row) : null;
  }

  /** For password sign-in only */
  public async findCredentials(email: string): Promise<{ user: User; passwordHash: string } | null> {
    const row = await this.findRow(email);
    return row ? { user: toUser(row), passwordHash: row.passwordHash } : null;
  }

  public async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    ${updatePasswordHash}
  }

  private async findRow(email: string): Promise<UserRow | null | undefined> {
    const normalized = normalize(email);
    return ${findByEmail};
  }
}

function normalize(email: string): string {
  return email.trim().normalize("NFC").toLowerCase();
}

${mappers(roles, rolesAsText)}
`.trim()
	};
}
