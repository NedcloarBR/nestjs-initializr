import type { PrismaDatabaseConfig } from "../databases.js";

export function PrismaBaseTemplates(database: PrismaDatabaseConfig, moduleFormat: "cjs" | "esm" = "cjs") {
	return {
		prismaConfig: {
			name: "prisma.config.ts",
			path: "",
			content: `
import "dotenv/config";
import path from "node:path";
import { defineConfig, env } from "prisma/config"

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
})

  `.trim()
		},
		prismaSchema: {
			name: "schema.prisma",
			path: "prisma",
			content: `
generator client {
  provider        = "prisma-client"
  output          = "../src/generated/prisma"
  moduleFormat    = "${moduleFormat}"
}

datasource db {
  provider = "${database.provider}"
}
  `.trim()
		},
		dotenv: {
			content: database.env.join("\n")
		}
	};
}
