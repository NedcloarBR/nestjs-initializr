import { useEffect, useState } from "react";
import { checkVulnerabilities, type PackageVulnerabilityReport } from "@/lib/vulnerabilities";

interface PackageVersion {
	name: string;
	version: string;
}

/** Vulnerability reports keyed by package name */
export function useVulnerabilities(packages: PackageVersion[]): Record<string, PackageVulnerabilityReport> {
	const [reports, setReports] = useState<Record<string, PackageVulnerabilityReport>>({});
	const key = packages.map((pkg) => `${pkg.name}@${pkg.version}`).join(",");

	useEffect(() => {
		if (key === "") {
			setReports({});
			return;
		}
		let cancelled = false;
		const list = key.split(",").map((entry) => {
			const at = entry.lastIndexOf("@");
			return { name: entry.slice(0, at), version: entry.slice(at + 1) };
		});
		checkVulnerabilities(list).then((result) => {
			if (!cancelled && result) setReports(Object.fromEntries(result.map((report) => [report.name, report])));
		});
		return () => {
			cancelled = true;
		};
	}, [key]);

	return reports;
}
