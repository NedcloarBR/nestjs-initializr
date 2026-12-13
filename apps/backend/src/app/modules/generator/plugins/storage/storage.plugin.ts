import { Plugin } from "../../../../common/index.js";
import type { GeneratorContext } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";
import { randomSecret } from "../../core/env-secrets.js";
import {
	FILES_DIR,
	STORAGE_DRIVERS,
	STORAGE_FOLDER,
	type StorageDriver,
	storageConfigNamespace,
	storageEnv,
	storageFiles
} from "./templates/index.js";

/**
 * Storage Plugin - @nestjs/storage with a private disk behind signed URLs
 *
 * local keeps the files in a folder (a volume in Docker) and serves the signed URLs at /files;
 * s3 works with AWS S3, Cloudflare R2, MinIO and other S3-compatible stores. STORAGE_DRIVER picks one at startup
 */
@Plugin({
	name: "storage",
	displayName: "Storage",
	description: "Files on a local folder or S3-compatible storage with @nestjs/storage, behind signed URLs",
	priority: 400,
	nestVersions: ["12"],
	options: { drivers: { multiple: true, values: STORAGE_DRIVERS, default: ["local"] } }
})
export class StoragePlugin extends BasePlugin {
	shouldActivate(ctx: GeneratorContext): boolean {
		return ctx.metadata.modules?.includes("storage") ?? false;
	}

	protected onGenerate(): void {
		const selected = this.getOption<StorageDriver[]>("drivers");
		this.addPkg("@nestjs/storage");

		// The local disk refuses signing keys shorter than 32 characters
		const signingKey = `${randomSecret("storage-signing-a")}${randomSecret("storage-signing-b")}`;
		this.appendEnv(
			storageEnv(selected, signingKey),
			`Storage: ${selected.join(" or ")}${
				selected.includes("s3") ? " (credentials in AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY)" : ""
			}${selected.includes("local") ? "; STORAGE_URL is the /files route" : ""}`
		);
		if (selected.includes("local")) {
			// Opened through the signed URLs, never called by hand
			this.addApiDocs({ rules: [{ on: "@Controller(", within: FILES_DIR, add: ["ApiExcludeController()"] }] });
			this.addDocker({ dataFolders: [STORAGE_FOLDER] });
			this.appendToFile("", ".gitignore", `\n# Files of STORAGE_DRIVER=local\n${STORAGE_FOLDER}`);
		}
		if (this.withConfig) this.addConfigNamespace(storageConfigNamespace(selected));

		for (const file of storageFiles(this.withConfig, selected)) this.createFile(file.name, file.path, file.content);
		this.setConstants({ import: "FilesModule", from: `${FILES_DIR}/files.module` });
	}
}
