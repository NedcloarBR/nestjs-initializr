import { z } from "zod";
import { architectures, defaultArchitecture } from "@/constants/architectures";
import { loggers } from "@/constants/loggers";
import { defaultNestVersion, mainTypes, moduleFormats, nestVersions } from "@/constants/nest-versions";
import { defaultNodeVersion, nodeVersions } from "@/constants/node-versions";
import { defaultValidator, validators } from "@/constants/validators";

export const generatorFormSchema = (t: (arg: string) => string) =>
	z.object({
		nestVersion: z.enum(nestVersions).default(defaultNestVersion),
		moduleFormat: z.enum(moduleFormats).default("cjs"),
		mainType: z.enum(mainTypes).default("fastify"),
		projectName: z
			.string()
			.min(1, t("FormSchema.projectName.min"))
			.max(214, t("FormSchema.projectName.max"))
			.regex(/^(?:@[a-z0-9-*~][a-z0-9-._~]*\/)?[a-z0-9-*~][a-z0-9-._~]*$/, t("FormSchema.projectName.regex"))
			.default(t("FormSchema.projectName.default")),
		projectDescription: z.string().optional().default(t("FormSchema.projectDescription.default")),
		nodeVersion: z.enum(nodeVersions).default(defaultNodeVersion),
		packageManager: z.enum(["npm", "yarn", "pnpm"]).default("npm"),
		modules: z.array(z.string()).optional().default([]),
		moduleOptions: z
			.record(z.string(), z.record(z.string(), z.union([z.string(), z.array(z.string())])))
			.optional()
			.default({}),
		extras: z.array(z.string()).optional().default([]),
		linterFormatter: z.enum(["biome", "eslint-prettier", "oxlint-prettier"]).optional().nullable().default(null),
		logger: z.enum(loggers).optional().nullable().default(null),
		validator: z.enum(validators).optional().default(defaultValidator),
		architecture: z.enum(architectures).optional().default(defaultArchitecture),
		docker: z.boolean().optional().default(false),
		testRunner: z.enum(["jest", "vitest"]).optional().nullable().default(null),
		extraPackages: z
			.array(
				z.object({
					name: z.string(),
					version: z.string(),
					dev: z.boolean().optional().default(false),
					description: z.string().optional(),
					links: z.object({
						npm: z.string().url().optional(),
						repository: z.string().url().optional()
					})
				})
			)
			.optional()
			.default([])
	});
