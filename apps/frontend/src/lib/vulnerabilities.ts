export type VulnerabilitySeverity = "critical" | "high" | "moderate" | "low" | "unknown";

export interface PackageVulnerability {
	id: string;
	aliases: string[];
	severity: VulnerabilitySeverity;
	summary: string;
	fixedIn: string | null;
	url: string;
}

export interface PackageVulnerabilityReport {
	name: string;
	version: string;
	vulnerabilities: PackageVulnerability[];
	recommendedVersion: string | null;
}

interface PackageVersion {
	name: string;
	version: string;
}

const reports = new Map<string, PackageVulnerabilityReport>();
const keyOf = (pkg: PackageVersion) => `${pkg.name}@${pkg.version}`;

/** Reports for the given packages; null when the vulnerability database is unavailable, so callers can proceed without warnings */
export async function checkVulnerabilities(packages: PackageVersion[]): Promise<PackageVulnerabilityReport[] | null> {
	const missing = packages.filter((pkg) => !reports.has(keyOf(pkg)));

	if (missing.length > 0) {
		try {
			const response = await fetch("/api/vulnerabilities/check", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ packages: missing.map(({ name, version }) => ({ name, version })) })
			});
			if (!response.ok) return null;
			for (const report of (await response.json()) as PackageVulnerabilityReport[]) {
				reports.set(keyOf(report), report);
			}
		} catch {
			return null;
		}
	}

	return packages.flatMap((pkg) => reports.get(keyOf(pkg)) ?? []);
}

/** The most severe vulnerability comes first (the backend sorts them) */
export function highestSeverity(report: PackageVulnerabilityReport): VulnerabilitySeverity | null {
	return report.vulnerabilities[0]?.severity ?? null;
}

export function vulnerableOnly(list: PackageVulnerabilityReport[] | null): PackageVulnerabilityReport[] {
	return (list ?? []).filter((report) => report.vulnerabilities.length > 0);
}
