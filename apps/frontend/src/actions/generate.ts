import { strFromU8, unzipSync } from "fflate";
import { saveAs } from "file-saver";
import { formToConfig } from "@/lib/form-to-config";
import type { ConfigStructure } from "@/types/config";
import type { GeneratorFormDataType } from "@/types/form";
import { addRecentHistory } from "@/utils/history";

const targets = {
	project: { url: "/api/generator", fileName: "project.zip" },
	config: { url: "/api/generator/config", fileName: "nestjs-initializr.json" }
};

export type GenerateMode = keyof typeof targets;

/** `details` explain a selection the generator refused; without them the failure was in the connection or the server */
export class GenerateError extends Error {
	public constructor(
		public readonly details: string[] = [],
		public readonly isRateLimited = false
	) {
		super("The generator did not return a file");
	}
}

async function readErrorDetails(response: Response): Promise<string[]> {
	if (response.status !== 400) return [];
	const body: unknown = await response.json().catch(() => null);
	const message = body && typeof body === "object" && "message" in body ? body.message : [];
	return [message].flat().filter((item): item is string => typeof item === "string");
}

async function requestFile(config: ConfigStructure, mode: GenerateMode): Promise<{ name: string; blob: Blob }> {
	const { url, fileName } = targets[mode];

	const response = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(config)
	}).catch((cause) => {
		console.error(cause);
		throw new GenerateError();
	});
	if (!response.ok) throw new GenerateError(await readErrorDetails(response), response.status === 429);

	const name = response.headers.get("Content-Disposition")?.split("filename=")[1]?.replaceAll('"', "") || fileName;
	return { name, blob: await response.blob() };
}

/** Downloads the project or the config and returns the name of the file */
export async function generate(values: GeneratorFormDataType, mode: GenerateMode): Promise<string> {
	const config = formToConfig(values);
	const { name, blob } = await requestFile(config, mode);
	saveAs(blob, name);
	addRecentHistory(config);
	return name;
}

/** Generates the project and returns its text files by path, without downloading it */
export async function preview(values: GeneratorFormDataType): Promise<Record<string, string>> {
	const { blob } = await requestFile(formToConfig(values), "project");
	const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()));
	return Object.fromEntries(
		Object.entries(entries)
			.filter(([path]) => !path.endsWith("/"))
			.map(([path, bytes]) => [path, strFromU8(bytes)])
	);
}
