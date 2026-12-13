import "reflect-metadata";
import { generateProject } from "../../../../../helpers/generate-project.js";

describe("database modules", () => {
	it("gives every module a database of its own on a shared server", async () => {
		const { file, errors } = await generateProject({
			modules: ["config", "prisma-standalone", "typeorm", "sequelize"],
			docker: true,
			moduleOptions: {
				"prisma-standalone": { database: "postgres" },
				typeorm: { database: "postgres" },
				sequelize: { database: "postgres" }
			}
		});
		const env = file(".env");
		const compose = file("docker-compose.yml");

		expect(errors).toEqual([]);
		expect(env).toMatch(/^DATABASE_URL=postgresql:\/\/.*\/mydb$/m);
		expect(env).toMatch(/^TYPEORM_DATABASE_URL=postgresql:\/\/.*\/typeorm$/m);
		expect(env).toMatch(/^SEQUELIZE_DATABASE_URL=postgresql:\/\/.*\/sequelize$/m);
		expect(env.match(/^POSTGRES_PASSWORD=/gm)).toHaveLength(1);
		expect(compose.match(/^ {2}postgres:$/gm)).toHaveLength(1);
		expect(compose).toContain(
			// biome-ignore lint/suspicious/noTemplateCurlyInString: docker compose variables
			"TYPEORM_DATABASE_URL=postgresql://${POSTGRES_USERNAME}:${POSTGRES_PASSWORD}@postgres:5432/typeorm"
		);
		expect(file("docker/postgres/databases.sql")).toMatch(/CREATE DATABASE sequelize;\nCREATE DATABASE typeorm;/);
		expect(file("src/database/typeorm/typeorm.module.ts")).toContain("inject: [typeormDatabaseConfig.KEY");
	});

	it("runs each module on the server it chose", async () => {
		const { file, errors } = await generateProject({
			modules: ["typeorm", "sequelize", "mongoose"],
			docker: true,
			moduleOptions: { typeorm: { database: "mysql" }, sequelize: { database: "sqlite" } }
		});
		const compose = file("docker-compose.yml");

		expect(errors).toEqual([]);
		expect(compose).toMatch(/^ {2}mysql:$/m);
		expect(compose).toMatch(/^ {2}mongodb:$/m);
		expect(file("docker/mysql/grants.sh")).toContain("CREATE DATABASE IF NOT EXISTS \\`typeorm\\`;");
		expect(file(".env")).toContain("SEQUELIZE_DATABASE_URL=file:./data/sequelize.db");
		expect(file("src/config/sequelize.options.ts")).toContain(
			'storage: process.env.SEQUELIZE_DATABASE_URL!.replace(/^file:/, "")'
		);
	});

	it("checks the connection of every database module in the health check", async () => {
		const { file } = await generateProject({
			modules: ["health", "typeorm", "sequelize", "mongoose"],
			moduleOptions: { typeorm: { database: "sqlite" }, sequelize: { database: "sqlite" } }
		});
		const controller = file("src/modules/health/health.controller.ts");

		for (const orm of ["typeorm", "sequelize", "mongoose"]) {
			expect(controller).toContain(`() => this.${orm}.pingCheck("${orm}")`);
		}
	});

	it("still keeps a single Prisma setup", async () => {
		const { errors } = await generateProject({ modules: ["prisma-standalone", "nestjs-prisma"] });

		expect(errors.join()).toMatch(/conflict/i);
	});
});

describe("SQL Server in Docker", () => {
	it("builds its image from docker/sqlserver, whose start script creates the databases of the other modules", async () => {
		const { errors, file } = await generateProject({
			modules: ["typeorm", "sequelize"],
			docker: true,
			nestVersion: "12",
			packageJson: { name: "app", nodeVersion: "24", description: "" },
			moduleOptions: { typeorm: { database: "sqlserver" }, sequelize: { database: "sqlserver" } }
		});

		expect(errors).toEqual([]);
		expect(file("docker-compose.yml")).toContain("build: ./docker/sqlserver");
		expect(file("docker/sqlserver/Dockerfile")).toContain('CMD ["/opt/mssql/bin/start.sh"]');
		expect(file("docker/sqlserver/start.sh")).toContain("IF DB_ID('$database') IS NULL CREATE DATABASE");
		expect(file(".env")).toContain("SQLSERVER_DATABASES=sequelize,typeorm");
	});
});
