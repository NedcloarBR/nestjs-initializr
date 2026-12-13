import type { ConfigNamespace } from "../../../core/config-namespaces.js";

export const databaseConfigNamespace: ConfigNamespace = {
	name: "database",
	validators: ["IsNotEmpty", "IsString"],
	environment: `
  @IsString()
  @IsNotEmpty()
  public DATABASE_URL!: string;
`,
	config: "url: env.DATABASE_URL"
};
