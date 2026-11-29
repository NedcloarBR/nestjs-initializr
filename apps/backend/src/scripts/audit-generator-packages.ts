/**
 * Audits the package versions generated projects receive: resolves every catalog range, for each
 * supported NestJS/Node.js combination, to the version npm would install today and looks it up in OSV.
 * Exits with 1 when a high or critical vulnerability already has a fix (the catalog range must be bumped).
 *
 * Usage: yarn nx build backend && node apps/backend/dist/scripts/audit-generator-packages.js
 */
import { appendFileSync } from "node:fs";
import semver from "semver";
import { NEST_VERSIONS, SUPPORTED_NODE_VERSIONS } from "../app/constants/nest-versions.js";
import {
	DEV_NPM_DEPENDENCIES,
	type DevNpmPackageKey,
	NPM_DEPENDENCIES,
	type NpmPackageKey,
	resolveDevPackage,
	resolvePackage
} from "../app/constants/packages/index.js";
import { recommendVersion, toPackageVulnerability } from "../app/modules/vulnerability/osv.js";
import type { PackageVulnerability } from "../app/modules/vulnerability/vulnerability.types.js";
import type { OsvBatchResponse, OsvVulnerability } from "../types/osv.js";

const OSV_API = "https://api.osv.dev/v1";
const BLOCKING = new Set(["critical", "high"]);

interface CatalogEntry {
	name: string;
	range: string;
	/** NestJS/Node.js combinations that get this range, e.g. "12/node24" */
	targets: Set<string>;
}

interface Finding extends CatalogEntry {
	version: string;
	vulnerabilities: PackageVulnerability[];
}

function collectCatalog(): CatalogEntry[] {
	const entries = new Map<string, CatalogEntry>();
	for (const nestVersion of NEST_VERSIONS) {
		for (const nodeVersion of SUPPORTED_NODE_VERSIONS[nestVersion]) {
			const target = { nestVersion, nodeVersion };
			const resolved = [
				...(Object.keys(NPM_DEPENDENCIES) as NpmPackageKey[]).map((key) => resolvePackage(key, target)),
				...(Object.keys(DEV_NPM_DEPENDENCIES) as DevNpmPackageKey[]).map((key) => resolveDevPackage(key, target))
			];
			for (const pkg of resolved) {
				const key = `${pkg.name}@${pkg.version}`;
				const entry = entries.get(key) ?? { name: pkg.name, range: pkg.version, targets: new Set<string>() };
				entry.targets.add(`${nestVersion}/node${nodeVersion}`);
				entries.set(key, entry);
			}
		}
	}
	return [...entries.values()];
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
	const response = await fetch(url, init);
	if (!response.ok) throw new Error(`${init?.method ?? "GET"} ${url} -> ${response.status}`);
	return (await response.json()) as T;
}

const publishedVersions = new Map<string, Promise<string[]>>();

function getPublishedVersions(name: string): Promise<string[]> {
	let versions = publishedVersions.get(name);
	if (!versions) {
		versions = fetchJson<{ versions: Record<string, unknown> }>(
			`https://registry.npmjs.org/${name.replace("/", "%2F")}`,
			{ headers: { Accept: "application/vnd.npm.install-v1+json" } }
		).then((packument) => Object.keys(packument.versions));
		publishedVersions.set(name, versions);
	}
	return versions;
}

async function queryOsv(packages: { name: string; version: string }[]): Promise<string[][]> {
	const ids: string[][] = [];
	for (let start = 0; start < packages.length; start += 500) {
		const chunk = packages.slice(start, start + 500);
		const { results } = await fetchJson<OsvBatchResponse>(`${OSV_API}/querybatch`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				queries: chunk.map((pkg) => ({ package: { name: pkg.name, ecosystem: "npm" }, version: pkg.version }))
			})
		});
		ids.push(...chunk.map((_, index) => (results[index]?.vulns ?? []).map((vuln) => vuln.id)));
	}
	return ids;
}

function report(findings: Finding[], unresolved: CatalogEntry[], checked: number): string {
	const lines = ["## Generator packages audit", "", `Checked ${checked} catalog ranges against OSV.`, ""];
	if (findings.length > 0) {
		lines.push("| Package | Range | Installs | Vulnerabilities | Fix | Targets |", "|---|---|---|---|---|---|");
		for (const finding of findings) {
			const summary = finding.vulnerabilities.map((v) => `${v.severity}: ${v.aliases[0] ?? v.id}`).join("<br>");
			const targets = [...finding.targets].sort().join(", ");
			lines.push(
				`| ${finding.name} | \`${finding.range}\` | ${finding.version} | ${summary} | ${recommendVersion(finding.vulnerabilities) ?? "none"} | ${targets} |`
			);
		}
	} else {
		lines.push("No known vulnerabilities.");
	}
	if (unresolved.length > 0) {
		lines.push("", `Could not resolve: ${unresolved.map((entry) => `${entry.name}@${entry.range}`).join(", ")}`);
	}
	return lines.join("\n");
}

async function main(): Promise<void> {
	const catalog = collectCatalog();
	const unresolved: CatalogEntry[] = [];
	const resolved: (CatalogEntry & { version: string })[] = [];

	await Promise.all(
		catalog.map(async (entry) => {
			const version = semver.maxSatisfying(await getPublishedVersions(entry.name), entry.range);
			if (version) resolved.push({ ...entry, version });
			else unresolved.push(entry);
		})
	);

	const ids = await queryOsv(resolved);
	const advisories = new Map<string, OsvVulnerability>();
	await Promise.all(
		[...new Set(ids.flat())].map(async (id) => {
			advisories.set(id, await fetchJson<OsvVulnerability>(`${OSV_API}/vulns/${encodeURIComponent(id)}`));
		})
	);

	const findings: Finding[] = resolved
		.map((entry, index) => ({
			...entry,
			vulnerabilities: ids[index].map((id) =>
				toPackageVulnerability(advisories.get(id) as OsvVulnerability, entry.name, entry.version)
			)
		}))
		.filter((finding) => finding.vulnerabilities.length > 0)
		.sort((a, b) => a.name.localeCompare(b.name));

	const markdown = report(findings, unresolved, catalog.length);
	console.log(markdown);
	if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);

	const blocking = findings.filter((finding) =>
		finding.vulnerabilities.some((v) => BLOCKING.has(v.severity) && v.fixedIn !== null)
	);
	if (blocking.length > 0 || unresolved.length > 0) {
		console.error(
			`\n${blocking.length} package range(s) install a version with a fixable high/critical vulnerability; ${unresolved.length} range(s) could not be resolved.`
		);
		process.exitCode = 1;
	}
}

await main();
