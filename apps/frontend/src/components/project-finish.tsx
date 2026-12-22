"use client";

import { Eye, Rocket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFormContext, useWatch } from "react-hook-form";
import { SiGithub } from "react-icons/si";
import type { GeneratorFormInputType } from "@/types/form";
import { Brand } from "./brand";
import { Button, Spinner } from "./ui";
import { Kbd } from "./ui/kbd";

const REPOSITORY = "https://github.com/NedcloarBR/nestjs-initializr";
const ICON_THEME = "https://github.com/material-extensions/vscode-material-icon-theme";

interface Props {
	isGenerating: boolean;
	isPreviewing: boolean;
	isBusy: boolean;
	onPreview: () => void;
}

/** End of the form: what will be generated and the two ways out, then the credits */
export function ProjectFinish({ isGenerating, isPreviewing, isBusy, onPreview }: Props) {
	const t = useTranslations("Generator.Finish");
	const { control } = useFormContext<GeneratorFormInputType>();
	const [modules, extraPackages, projectName] = useWatch({
		control,
		name: ["modules", "extraPackages", "projectName"]
	});

	return (
		<footer className="space-y-10 border-t pt-14">
			<div className="bg-card/70 relative overflow-hidden rounded-2xl border p-6 sm:p-8">
				<div
					aria-hidden
					className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-[radial-gradient(circle,var(--primary)_0%,transparent_65%)] opacity-15"
				/>
				<div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
					<div className="space-y-2">
						<h2 className="text-2xl font-bold tracking-[-0.01em]">{t("title")}</h2>
						<p className="max-w-lg leading-relaxed">
							{t(modules?.length ? "summary" : "summaryEmpty", {
								name: projectName || "project",
								modules: modules?.length ?? 0,
								packages: extraPackages?.length ?? 0
							})}
						</p>
					</div>
					<div className="flex shrink-0 flex-wrap gap-2">
						<Button type="button" variant="outline" className="h-10" disabled={isBusy} onClick={onPreview}>
							{isPreviewing ? <Spinner /> : <Eye aria-hidden />}
							{t("preview")}
						</Button>
						<Button type="submit" className="h-10 px-4" disabled={isBusy}>
							{isGenerating ? <Spinner /> : <Rocket aria-hidden />}
							{t("generate")}
							<Kbd keys={["mod", "enter"]} className="[&_kbd]:border-white/35 [&_kbd]:bg-white/10" />
						</Button>
					</div>
				</div>
			</div>

			<div className="text-muted-foreground flex flex-col gap-3 text-[13px] sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-center gap-3">
					<Brand title="NestJS Initializr" />
					<span>{t("license")}</span>
				</div>
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1">
					<a
						href={ICON_THEME}
						target="_blank"
						rel="noopener noreferrer"
						className="hover:text-heading transition-colors">
						{t("icons")}
					</a>
					<a
						href={REPOSITORY}
						target="_blank"
						rel="noopener noreferrer"
						className="hover:text-heading flex items-center gap-1.5 transition-colors">
						<SiGithub aria-hidden className="size-3.5" />
						{t("repository")}
					</a>
				</div>
			</div>
		</footer>
	);
}
