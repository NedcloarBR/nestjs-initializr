import { Package } from "lucide-react";
import { useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import { useVulnerabilities } from "@/hooks/use-vulnerabilities";
import type { SimpleNPMPackage } from "@/types/npm";
import { ExtraPackage } from ".";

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
					<div className="rounded-full bg-muted/50 p-4">
						<Package className="h-8 w-8 text-muted-foreground/60" />
					</div>
					<div className="space-y-1">
						<p className="font-medium text-muted-foreground text-sm">{t("noPackages")}</p>
						<p className="text-muted-foreground/70 text-xs">{t("info")}</p>
					</div>
				</div>
			)}
			{(field.value as SimpleNPMPackage[]).map((pkg) => (
				<ExtraPackage.Card key={pkg.name} packageData={pkg} vulnerabilityReport={reports[pkg.name]} />
			))}
		</div>
	);
}
