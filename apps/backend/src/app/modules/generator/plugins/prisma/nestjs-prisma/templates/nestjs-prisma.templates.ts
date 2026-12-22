import type { SqlDatabaseConfig } from "../../../database/databases.js";

export function NestJSPrismaTemplates(withConfigModule: boolean, adapter: SqlDatabaseConfig["adapter"]) {
	const url = withConfigModule ? "config.url" : "process.env.DATABASE_URL";

	return {
		constants: {
			name: "prisma.constants.ts",
			path: "src/database/prisma",
			content: `
/** Token of the Prisma client; a string because nestjs-prisma does not accept symbols (notiz-dev/nestjs-prisma#118) */
export const PRISMA_SERVICE = "PRISMA_SERVICE";
`.trim()
		},
		module: {
			name: "prisma.module.ts",
			path: "src/database/prisma",
			content: `
import { Module } from "@nestjs/common";
import { CustomPrismaModule } from "nestjs-prisma/dist/custom";
import { prisma } from "./prisma.extension";
${withConfigModule ? 'import { type PrismaDatabaseConfig, prismaDatabaseConfig } from "@/config";' : ""}
import { PRISMA_SERVICE } from "@/database/prisma/prisma.constants";

@Module({
  imports: [
    CustomPrismaModule.forRootAsync({
      name: PRISMA_SERVICE,
      isGlobal: true,
      useFactory: (${withConfigModule ? "config: PrismaDatabaseConfig" : ""}) => {
        return prisma${withConfigModule ? "(config)" : "()"};
      },
      ${withConfigModule ? "inject: [prismaDatabaseConfig.KEY]" : ""}
    }),
  ],
})
export class PrismaModule {}
`.trim()
		},
		extension: {
			name: "prisma.extension.ts",
			path: "src/database/prisma",
			content: `
import { ${adapter.name} } from "${adapter.package}";
import { PrismaClient } from "@/__generated__/prisma/client";
${withConfigModule ? 'import type { PrismaDatabaseConfig } from "@/config";' : ""}

export const prisma = (${withConfigModule ? "config: PrismaDatabaseConfig" : ""}) => {
  const adapter = new ${adapter.name}(${adapter.options(url)});
  return new PrismaClient({ adapter });
}

export type PrismaClientType = ReturnType<typeof prisma>;
`.trim()
		}
	};
}
