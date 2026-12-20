import { Package } from "lucide-react";
import { useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import { useVulnerabilities } from "@/hooks/use-vulnerabilities";
import type { SimpleNPMPackage } from "@/types/npm";
import { ExtraPackageCard } from "./extra-package-card";

export function ExtraPackagesList() {
	const t = useTranslations("Generator.ExtraPackages");
	const { control } = useFormContext();
	const { field } = useController({
		name: "extraPackages",
		control
	});
	const reports = useVulnerabilities(field.value as SimpleNPMPackage[]);

	return (
		<div className="space-y-3">
			{field.value.length === 0 && (
				<div className="flex h-full min-h-[200px] w-full flex-col items-center justify-center gap-3 text-center">
					<div className="bg-muted/50 rounded-full p-4">
						<Package className="text-muted-foreground/60 h-8 w-8" />
					</div>
					<div className="space-y-1">
						<p className="text-muted-foreground text-sm font-medium">{t("noPackages")}</p>
						<p className="text-muted-foreground/70 text-xs">{t("info")}</p>
					</div>
				</div>
			)}
			{(field.value as SimpleNPMPackage[]).map((pkg) => (
				<ExtraPackageCard key={pkg.name} packageData={pkg} vulnerabilityReport={reports[pkg.name]} />
			))}
		</div>
	);
}
