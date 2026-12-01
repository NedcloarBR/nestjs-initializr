/**
 * Audits the package versions generated projects receive: resolves every catalog range, for each
 * supported NestJS/Node.js combination, to the version npm would install today, looks it up in OSV
 * and compares it with the latest release.
 *
 * - Exits with 1 when a high or critical vulnerability already has a fix (the catalog range must be bumped).
 * - Writes a Markdown report to the job summary and, with REPORT_FILE, to that file.
 * - Sets the `actionable` step output: true when something needs a catalog change (vulnerability with a fix,
 *   update on the newest NestJS major that is not capped on purpose, or a range that resolves to nothing).
 *
 * Usage: yarn nx build backend && node apps/backend/dist/scripts/audit-generator-packages.js
 */
import { appendFileSync, writeFileSync } from "node:fs";
import semver from "semver";
import { NEST_VERSIONS, type NestVersion, SUPPORTED_NODE_VERSIONS } from "../app/constants/nest-versions.js";
import {
	DEV_NPM_DEPENDENCIES,
	type DevNpmPackageKey,
	NODE_VERSION_OVERRIDES,
	NPM_DEPENDENCIES,
	type NpmPackageKey,
	resolveDevPackage,
	resolvePackage,
	VERSION_CAPS
} from "../app/constants/packages/index.js";
import { recommendVersion, toPackageVulnerability } from "../app/modules/vulnerability/osv.js";
import type { PackageVulnerability } from "../app/modules/vulnerability/vulnerability.types.js";
import type { OsvBatchResponse, OsvVulnerability } from "../types/osv.js";

const OSV_API = "https://api.osv.dev/v1";
const BLOCKING = new Set(["critical", "high"]);
const NEWEST_NEST: NestVersion = NEST_VERSIONS[NEST_VERSIONS.length - 1];

type PackageKey = NpmPackageKey | DevNpmPackageKey;

interface CatalogEntry {
	key: PackageKey;
	name: string;
	range: string;
	/** NestJS/Node.js combinations that get this range, e.g. "12/node24" */
	targets: string[];
	/** Node.js versions whose override set this range on the newest NestJS major */
	nodeOverrides: string[];
}

interface ResolvedEntry extends CatalogEntry {
	version: string;
	latest: string;
}

interface Finding extends ResolvedEntry {
	vulnerabilities: PackageVulnerability[];
}

interface Update extends ResolvedEntry {
	major: boolean;
	capReason?: string;
}

function collectCatalog(): CatalogEntry[] {
	const entries = new Map<string, CatalogEntry>();
	for (const nestVersion of NEST_VERSIONS) {
		for (const nodeVersion of SUPPORTED_NODE_VERSIONS[nestVersion]) {
			const target = { nestVersion, nodeVersion };
			const resolved = [
				...(Object.keys(NPM_DEPENDENCIES) as NpmPackageKey[]).map((key) => ({ key, ...resolvePackage(key, target) })),
				...(Object.keys(DEV_NPM_DEPENDENCIES) as DevNpmPackageKey[]).map((key) => ({
					key,
					...resolveDevPackage(key, target)
				}))
			];
			for (const pkg of resolved) {
				const id = `${pkg.name}@${pkg.version}`;
				const entry = entries.get(id) ?? {
					key: pkg.key,
					name: pkg.name,
					range: pkg.version,
					targets: [],
					nodeOverrides: []
				};
				entry.targets.push(`${nestVersion}/node${nodeVersion}`);
				if (nestVersion === NEWEST_NEST && NODE_VERSION_OVERRIDES[nodeVersion][pkg.key] !== undefined) {
					entry.nodeOverrides.push(nodeVersion);
				}
				entries.set(id, entry);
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

interface Packument {
	versions: Record<string, unknown>;
	"dist-tags": { latest?: string };
}

const packuments = new Map<string, Promise<Packument>>();

function getPackument(name: string): Promise<Packument> {
	let packument = packuments.get(name);
	if (!packument) {
		packument = fetchJson<Packument>(`https://registry.npmjs.org/${name.replace("/", "%2F")}`, {
			headers: { Accept: "application/vnd.npm.install-v1+json" }
		});
		packuments.set(name, packument);
	}
	return packument;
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

async function findVulnerabilities(resolved: ResolvedEntry[]): Promise<Finding[]> {
	const ids = await queryOsv(resolved);
	const advisories = new Map<string, OsvVulnerability>();
	await Promise.all(
		[...new Set(ids.flat())].map(async (id) => {
			advisories.set(id, await fetchJson<OsvVulnerability>(`${OSV_API}/vulns/${encodeURIComponent(id)}`));
		})
	);

	return resolved
		.map((entry, index) => ({
			...entry,
			vulnerabilities: ids[index].map((id) =>
				toPackageVulnerability(advisories.get(id) as OsvVulnerability, entry.name, entry.version)
			)
		}))
		.filter((finding) => finding.vulnerabilities.length > 0);
}

/** Updates are only tracked for the newest NestJS major; older majors stay on their baseline on purpose */
function findUpdates(resolved: ResolvedEntry[]): Update[] {
	return resolved
		.filter((entry) => entry.targets.some((target) => target.startsWith(`${NEWEST_NEST}/`)))
		.filter((entry) => semver.prerelease(entry.latest) === null && semver.gt(entry.latest, entry.version))
		.filter((entry) => !semver.satisfies(entry.latest, entry.range))
		.map((entry) => {
			const nodeCap = entry.nodeOverrides.length > 0 ? `matches Node.js ${entry.nodeOverrides.join("/")}` : undefined;
			return {
				...entry,
				major: semver.major(entry.latest) > semver.major(entry.version),
				capReason: VERSION_CAPS[entry.key] ?? nodeCap
			};
		});
}

const byName = (a: { name: string; range: string }, b: { name: string; range: string }) =>
	a.name.localeCompare(b.name) || a.range.localeCompare(b.range);

/** "NestJS 12" when every supported Node.js version gets the range, otherwise the exact combinations */
function targetsOf(entry: CatalogEntry): string {
	return NEST_VERSIONS.flatMap((major) => {
		const targets = entry.targets.filter((target) => target.startsWith(`${major}/`));
		if (targets.length === 0) return [];
		return targets.length === SUPPORTED_NODE_VERSIONS[major].length ? [`NestJS ${major}`] : targets;
	}).join(", ");
}

function vulnerabilityRows(findings: Finding[]): string[] {
	return findings.map((finding) => {
		const ids = finding.vulnerabilities.map((v) => `${v.severity} [${v.aliases[0] ?? v.id}](${v.url})`).join("<br>");
		const fix = recommendVersion(finding.vulnerabilities) ?? "none yet";
		return `| \`${finding.name}\` | \`${finding.range}\` | ${finding.version} | ${ids} | ${fix} | ${targetsOf(finding)} |`;
	});
}

function updateRows(updates: Update[], withReason = false): string[] {
	return updates.map(
		(update) =>
			`| \`${update.name}\` | \`${update.range}\` | ${update.version} | ${update.latest} | ${withReason ? update.capReason : targetsOf(update)} |`
	);
}

function report(findings: Finding[], updates: Update[], unresolved: CatalogEntry[], checked: number): string {
	const blocking = findings.filter((f) => f.vulnerabilities.some((v) => BLOCKING.has(v.severity) && v.fixedIn));
	const warnings = findings.filter((f) => !blocking.includes(f));
	const actionableUpdates = updates.filter((update) => !update.capReason);
	const capped = updates.filter((update) => update.capReason);
	const vulnerabilityHeader = [
		"| Package | Range | Installs | Vulnerabilities | Fixed in | Targets |",
		"|---|---|---|---|---|---|"
	];
	const updateHeader = ["| Package | Range | Installs | Latest | Targets |", "|---|---|---|---|---|"];

	const lines = [
		`Versions the generator puts in new projects (\`apps/backend/src/app/constants/packages\`), checked against OSV and the npm registry. Updates only cover NestJS ${NEWEST_NEST}.`,
		"",
		`Checked ${checked} catalog ranges on ${new Date().toISOString().slice(0, 10)}.`
	];
	if (blocking.length > 0) {
		lines.push(
			"",
			"### Vulnerabilities with a fix (high/critical)",
			"",
			...vulnerabilityHeader,
			...vulnerabilityRows(blocking)
		);
	}
	const majors = actionableUpdates.filter((update) => update.major);
	const minors = actionableUpdates.filter((update) => !update.major);
	if (majors.length > 0) lines.push("", "### Major updates", "", ...updateHeader, ...updateRows(majors));
	if (minors.length > 0)
		lines.push("", "### Minor and patch updates outside the range", "", ...updateHeader, ...updateRows(minors));
	if (unresolved.length > 0) {
		lines.push("", "### Ranges that resolve to no published version", "");
		lines.push(...unresolved.map((entry) => `- \`${entry.name}@${entry.range}\` (${targetsOf(entry)})`));
	}
	if (warnings.length > 0) {
		lines.push("", "### Other vulnerabilities", "", ...vulnerabilityHeader, ...vulnerabilityRows(warnings));
	}
	if (capped.length > 0) {
		lines.push(
			"",
			"<details><summary>Capped on purpose (<code>VERSION_CAPS</code> / Node.js overrides)</summary>",
			"",
			"| Package | Range | Installs | Latest | Reason |",
			"|---|---|---|---|---|",
			...updateRows(capped, true),
			"",
			"</details>"
		);
	}
	if (findings.length === 0 && actionableUpdates.length === 0 && unresolved.length === 0) {
		lines.push("", "Everything is up to date and free of known vulnerabilities.");
	}
	return lines.join("\n");
}

async function main(): Promise<void> {
	const catalog = collectCatalog();
	const unresolved: CatalogEntry[] = [];
	const resolved: ResolvedEntry[] = [];

	await Promise.all(
		catalog.map(async (entry) => {
			const packument = await getPackument(entry.name);
			const version = semver.maxSatisfying(Object.keys(packument.versions), entry.range);
			if (version) resolved.push({ ...entry, version, latest: packument["dist-tags"].latest ?? version });
			else unresolved.push(entry);
		})
	);
	resolved.sort(byName);
	unresolved.sort(byName);

	const findings = await findVulnerabilities(resolved);
	const updates = findUpdates(resolved);
	const markdown = report(findings, updates, unresolved, catalog.length);

	console.log(markdown);
	if (process.env.GITHUB_STEP_SUMMARY)
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Generator packages\n\n${markdown}\n`);
	if (process.env.REPORT_FILE) writeFileSync(process.env.REPORT_FILE, `${markdown}\n`);

	const blocking = findings.filter((f) => f.vulnerabilities.some((v) => BLOCKING.has(v.severity) && v.fixedIn));
	const actionable = blocking.length > 0 || unresolved.length > 0 || updates.some((update) => !update.capReason);
	if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `actionable=${actionable}\n`);

	if (blocking.length > 0 || unresolved.length > 0) {
		console.error(
			`\n${blocking.length} range(s) install a version with a fixable high/critical vulnerability; ${unresolved.length} range(s) resolve to no version.`
		);
		process.exitCode = 1;
	}
}

await main();
