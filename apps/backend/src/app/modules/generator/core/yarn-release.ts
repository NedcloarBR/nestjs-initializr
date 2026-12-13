import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { Logger } from "@nestjs/common";

/** The release a yarn project ships in .yarn/releases, so everyone runs the same Yarn without corepack */
export interface YarnRelease {
	version: string;
	/** Contents of bin/yarn.js of @yarnpkg/cli-dist, the single-file build Yarn itself installs with `yarn set version` */
	content: string;
}

/** State with the version of the release, for the Dockerfile to copy it */
export const YARN_RELEASE_STATE = "yarn:release";

const REGISTRY = "https://registry.npmjs.org/@yarnpkg/cli-dist/latest";
const CACHE_DIR = path.join(os.tmpdir(), "nestjs-initializr-cache", "yarn");
/** How long the newest version is trusted before the registry is asked again */
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

const logger = new Logger("YarnRelease");
let latest: { release: YarnRelease; checkedAt: number } | undefined;
let pending: Promise<YarnRelease | undefined> | undefined;

/** The newest Yarn release, from memory, the disk cache or npm; undefined only when none was ever downloaded */
export function getYarnRelease(): Promise<YarnRelease | undefined> {
	if (latest && Date.now() - latest.checkedAt < CHECK_INTERVAL_MS) return Promise.resolve(latest.release);
	pending ??= refresh().finally(() => {
		pending = undefined;
	});
	return pending;
}

async function refresh(): Promise<YarnRelease | undefined> {
	try {
		const release = await download();
		latest = { release, checkedAt: Date.now() };
		return release;
	} catch (error) {
		const cached = latest?.release ?? readNewestCached();
		logger.warn(
			`Could not fetch the latest Yarn (${String(error)}); ${cached ? `using ${cached.version}` : "none cached"}`
		);
		// Without the network the cached release is still good; ask again on the next interval
		if (cached) latest = { release: cached, checkedAt: Date.now() };
		return cached;
	}
}

async function download(): Promise<YarnRelease> {
	const meta = (await fetchWithTimeout(REGISTRY).then((response) => response.json())) as {
		version: string;
		dist: { tarball: string; integrity: string };
	};
	const cachedFile = path.join(CACHE_DIR, `yarn-${meta.version}.cjs`);
	if (fs.existsSync(cachedFile)) return { version: meta.version, content: fs.readFileSync(cachedFile, "utf-8") };

	const tarball = Buffer.from(new Uint8Array(await (await fetchWithTimeout(meta.dist.tarball)).arrayBuffer()));
	const [algorithm, expected] = meta.dist.integrity.split("-", 2);
	if (createHash(algorithm).update(tarball).digest("base64") !== expected) {
		throw new Error(`integrity mismatch for @yarnpkg/cli-dist@${meta.version}`);
	}
	const content = readTarEntry(gunzipSync(tarball), "package/bin/yarn.js").toString("utf-8");

	fs.mkdirSync(CACHE_DIR, { recursive: true });
	fs.writeFileSync(cachedFile, content);
	logger.log(`Cached Yarn ${meta.version}`);
	return { version: meta.version, content };
}

async function fetchWithTimeout(url: string): Promise<Response> {
	const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
	if (!response.ok) throw new Error(`${url} answered ${response.status}`);
	return response;
}

/** npm tarballs are plain ustar archives: a 512-byte header, then the file padded to 512 bytes */
function readTarEntry(tar: Buffer, name: string): Buffer {
	let offset = 0;
	while (offset + 512 <= tar.length) {
		const header = tar.subarray(offset, offset + 512);
		const entryName = header.subarray(0, 100).toString("utf-8").replace(/\0.*$/s, "");
		if (!entryName) break;
		const size = Number.parseInt(header.subarray(124, 136).toString("utf-8").replace(/\0.*$/s, "").trim(), 8);
		if (entryName === name) return tar.subarray(offset + 512, offset + 512 + size);
		offset += 512 + Math.ceil(size / 512) * 512;
	}
	throw new Error(`${name} not found in the tarball`);
}

function readNewestCached(): YarnRelease | undefined {
	if (!fs.existsSync(CACHE_DIR)) return undefined;
	const versions = fs
		.readdirSync(CACHE_DIR)
		.map((file) => /^yarn-(.+)\.cjs$/.exec(file)?.[1])
		.filter((version): version is string => version !== undefined)
		.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
	const version = versions.at(-1);
	if (!version) return undefined;
	return { version, content: fs.readFileSync(path.join(CACHE_DIR, `yarn-${version}.cjs`), "utf-8") };
}
