import type { SqlDatabaseConfig } from "../../../database/databases.js";

export function PrismaStandaloneTemplates(withConfigModule: boolean, adapter: SqlDatabaseConfig["adapter"]) {
	const url = withConfigModule ? "config.url" : "process.env.DATABASE_URL";

	return {
		module: {
			name: "prisma.module.ts",
			path: "src/database/prisma",
			content: `
import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Module({
  imports: [],
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
`.trim()
		},
		service: {
			name: "prisma.service.ts",
			path: "src/database/prisma",
			content: `
import { Injectable ${withConfigModule ? ", Inject" : ""} } from "@nestjs/common";
import { PrismaClient } from "@/__generated__/prisma/client";
import { ${adapter.name} } from "${adapter.package}";
${withConfigModule ? 'import { type PrismaDatabaseConfig, prismaDatabaseConfig } from "@/config";' : ""}

@Injectable()
export class PrismaService extends PrismaClient {
  public constructor(${withConfigModule ? "@Inject(prismaDatabaseConfig.KEY) config: PrismaDatabaseConfig" : ""}) {
    const adapter = new ${adapter.name}(${adapter.options(url)});
    super({ adapter });
  }
}
`.trim()
		}
	};
}
