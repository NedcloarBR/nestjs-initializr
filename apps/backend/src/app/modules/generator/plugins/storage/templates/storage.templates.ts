import type { GeneratedFile } from "../../../../../common/interfaces/index.js";
import { SERVICE_PORTS } from "../../../../../constants/generated-services.js";
import type { ConfigNamespace } from "../../../core/config-namespaces.js";

export const FILES_DIR = "src/modules/files";
/** Folder of STORAGE_DRIVER=local, relative to the working directory (a volume in Docker) */
export const STORAGE_FOLDER = "storage";

/** Where the files can live; STORAGE_DRIVER picks one of the chosen at startup */
export const STORAGE_DRIVERS = ["local", "s3"] as const;
export type StorageDriver = (typeof STORAGE_DRIVERS)[number];

const defaultUrl = `http://localhost:${SERVICE_PORTS.api}/api/files`;

interface DriverSpec {
	environment: string;
	config: string;
	/** Variables read without the config module */
	settings: string;
	settingsType: string;
	env: (signingKey: string) => string[];
	disk: string;
}

const drivers: Record<StorageDriver, DriverSpec> = {
	local: {
		environment: `
  @IsOptional()
  @IsString()
  public STORAGE_ROOT?: string;

  @IsUrl({ require_tld: false })
  public STORAGE_URL!: string;

  @MinLength(32)
  public STORAGE_SIGNING_KEY!: string;`,
		config: `local: {
    root: env.STORAGE_ROOT ?? "${STORAGE_FOLDER}",
    url: env.STORAGE_URL,
    signingKey: env.STORAGE_SIGNING_KEY
  }`,
		settings: `local: {
            root: process.env.STORAGE_ROOT ?? "${STORAGE_FOLDER}",
            url: process.env.STORAGE_URL ?? "${defaultUrl}",
            signingKey: process.env.STORAGE_SIGNING_KEY ?? ""
          }`,
		settingsType: "local: { root: string; url: string; signingKey: string };",
		env: (signingKey) => [
			`STORAGE_ROOT=${STORAGE_FOLDER}`,
			`STORAGE_URL=${defaultUrl}`,
			`STORAGE_SIGNING_KEY=${signingKey}`
		],
		disk: `case "local":
      // A container loses its files when it is replaced: use s3 when the API runs on several instances
      return new LocalDisk({
        root: local.root,
        signedUrls: { baseUrl: local.url, keys: [local.signingKey] }
      });`
	},
	s3: {
		environment: `
  @IsOptional()
  @IsString()
  public S3_BUCKET?: string;

  @IsOptional()
  @IsString()
  public S3_REGION?: string;

  @IsOptional()
  @IsString()
  public S3_ENDPOINT?: string;

  @IsOptional()
  @IsIn(["true", "false"])
  public S3_FORCE_PATH_STYLE?: string;`,
		config: `s3: {
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === "true"
  }`,
		settings: `s3: {
            bucket: process.env.S3_BUCKET,
            region: process.env.S3_REGION,
            endpoint: process.env.S3_ENDPOINT,
            forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true"
          }`,
		settingsType: "s3: { bucket?: string; region?: string; endpoint?: string; forcePathStyle: boolean };",
		env: () => ["S3_BUCKET=", "S3_REGION=", "S3_ENDPOINT=", "S3_FORCE_PATH_STYLE=false"],
		disk: `case "s3":
      if (!s3.bucket) throw new Error("S3_BUCKET is required when STORAGE_DRIVER is s3");
      // Credentials from AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY; signed URLs point at the bucket itself
      return new S3Disk({
        bucket: s3.bucket,
        region: s3.region || undefined,
        endpoint: s3.endpoint || undefined,
        // R2, MinIO and most self-hosted stores need it
        forcePathStyle: s3.forcePathStyle
      });`
	}
};

export function storageEnv(selected: readonly StorageDriver[], signingKey: string): string[] {
	return [`STORAGE_DRIVER=${selected[0]}`, ...selected.flatMap((driver) => drivers[driver].env(signingKey))];
}

export function storageConfigNamespace(selected: readonly StorageDriver[]): ConfigNamespace {
	const local = selected.includes("local");
	return {
		name: "storage",
		validators: ["IsIn", "IsOptional", "IsString", ...(local ? ["IsUrl", "MinLength"] : [])],
		imports: ['import { STORAGE_DRIVERS, type StorageDriver } from "@/modules/files/storage.constants";'],
		environment: `
  @IsOptional()
  @IsIn(STORAGE_DRIVERS)
  public STORAGE_DRIVER?: StorageDriver;
${selected.map((driver) => drivers[driver].environment).join("\n")}
`,
		config: [
			`driver: env.STORAGE_DRIVER ?? "${selected[0]}"`,
			...selected.map((driver) => drivers[driver].config)
		].join(",\n")
	};
}

function constantsTemplate(selected: readonly StorageDriver[]): GeneratedFile {
	return {
		name: "storage.constants.ts",
		path: FILES_DIR,
		content: `
/** Where the files can live, chosen with STORAGE_DRIVER */
export const STORAGE_DRIVERS = ${JSON.stringify(selected)} as const;
export type StorageDriver = (typeof STORAGE_DRIVERS)[number];

/** How long a download link works */
export const DOWNLOAD_URL_TTL = "15m";
`.trim()
	};
}

function optionsTemplate(withConfig: boolean, selected: readonly StorageDriver[]): GeneratedFile {
	const classes = selected.map((driver) => (driver === "local" ? "LocalDisk" : "S3Disk"));
	return {
		name: "storage.options.ts",
		path: FILES_DIR,
		content: `
import { ${[...classes, "type StorageModuleOptions"].join(", ")} } from "@nestjs/storage";
${withConfig ? 'import type { StorageConfig } from "@/config";\n' : ""}import { STORAGE_DRIVERS } from "./storage.constants";

${
	withConfig
		? "type StorageSettings = StorageConfig;"
		: `export interface StorageSettings {
  driver: string;
  ${selected.map((driver) => drivers[driver].settingsType).join("\n  ")}
}`
}

/**
 * One private disk, "files": only reachable through signed URLs. Every service and URL keeps working when
 * STORAGE_DRIVER changes; only this factory knows where the files are
 */
export function createStorageOptions(settings: StorageSettings): StorageModuleOptions {
  return { disks: { files: createDisk(settings) } };
}

function createDisk({ driver, ${selected.join(", ")} }: StorageSettings) {
  switch (driver) {
    ${selected.map((driver) => drivers[driver].disk).join("\n    ")}
    default:
      throw new Error(\`STORAGE_DRIVER must be one of \${STORAGE_DRIVERS.join(", ")} (got "\${String(driver)}")\`);
  }
}
`.trim()
	};
}

function filesModuleTemplate(withConfig: boolean, selected: readonly StorageDriver[]): GeneratedFile {
	const local = selected.includes("local");
	const factory = withConfig
		? "inject: [storageConfig.KEY],\n      useFactory: (config: StorageConfig) => createStorageOptions(config)"
		: `useFactory: () =>
        createStorageOptions({
          driver: process.env.STORAGE_DRIVER ?? "${selected[0]}",
          ${selected.map((driver) => drivers[driver].settings).join(",\n          ")}
        })`;
	return {
		name: "files.module.ts",
		path: FILES_DIR,
		content: `
import { Module } from "@nestjs/common";
import { StorageModule } from "@nestjs/storage";
${withConfig ? 'import { type StorageConfig, storageConfig } from "@/config";\n' : ""}${local ? 'import { FilesController } from "./files.controller";\n' : ""}import { FilesService } from "./files.service";
import { createStorageOptions } from "./storage.options";

/** StorageModule is global: any provider can inject StorageDisk (the "files" disk) */
@Module({
  imports: [
    StorageModule.forRootAsync({
      // Runs at startup: a short STORAGE_SIGNING_KEY or a missing S3_BUCKET stops the app there
      ${factory}
    })
  ],
  ${local ? "controllers: [FilesController],\n  " : ""}providers: [FilesService],
  exports: [FilesService]
})
export class FilesModule {}
`.trim()
	};
}

const filesControllerTemplate: GeneratedFile = {
	name: "files.controller.ts",
	path: FILES_DIR,
	content: `
import { Controller, Get, Req, Res } from "@nestjs/common";
import { StorageDisk, serveSignedUrl } from "@nestjs/storage";

/**
 * Serves the signed URLs of a local disk: checks the signature and the expiry, then streams the file (with Range
 * support). With s3 the URLs point at the bucket, and this route answers 404
 */
@Controller("files")
export class FilesController {
  public constructor(private readonly disk: StorageDisk) {}

  @Get()
  public download(@Req() request: unknown, @Res({ passthrough: true }) response: unknown) {
    return serveSignedUrl(this.disk, { req: request, res: response });
  }
}
`.trim()
};

const filesServiceTemplate: GeneratedFile = {
	name: "files.service.ts",
	path: FILES_DIR,
	content: `
import { Injectable } from "@nestjs/common";
import { StorageDisk } from "@nestjs/storage";
import { DOWNLOAD_URL_TTL } from "./storage.constants";

@Injectable()
export class FilesService {
  public constructor(private readonly disk: StorageDisk) {}

  /** Atomic: readers see the old file or the new one, and a failed write leaves nothing behind */
  public async save(key: string, body: Buffer | string, contentType?: string) {
    return this.disk.put(key, body, { contentType });
  }

  /** A link that works without credentials until it expires; check who may download the file before handing it out */
  public async downloadUrl(key: string, filename?: string): Promise<string> {
    return this.disk.signedUrl(key, { expiresIn: DOWNLOAD_URL_TTL, filename });
  }
}
`.trim()
};

export function storageFiles(withConfig: boolean, selected: readonly StorageDriver[]): GeneratedFile[] {
	return [
		constantsTemplate(selected),
		optionsTemplate(withConfig, selected),
		filesModuleTemplate(withConfig, selected),
		...(selected.includes("local") ? [filesControllerTemplate] : []),
		filesServiceTemplate
	];
}
