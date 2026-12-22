import { Bug, Eye, Link2, Rocket, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { mainTypeLabels } from "@/constants";
import type { GeneratorFormDataType } from "@/types/form";
import { Button, Spinner, Tooltip, TooltipContent, TooltipTrigger } from "./ui";

/** What is running, so only its button shows progress */
export type PendingAction = "project" | "config" | "preview" | null;

interface Props {
	pending: PendingAction;
	onPreview: () => void;
	onShare: () => void;
	onSaveConfig: () => void;
	onDebug?: () => void;
}

interface ActionProps {
	label: string;
	/** What the action does, shown on hover */
	hint: string;
	icon: ReactNode;
	disabled: boolean;
	onClick: () => void;
}

/** Only the icon fits on small screens, where the tooltip and the accessible name keep the meaning */
function SecondaryAction({ label, hint, icon, disabled, onClick }: ActionProps) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					type="button"
					variant="outline"
					size="lg"
					className="cursor-pointer px-3"
					disabled={disabled}
					aria-label={label}
					onClick={onClick}>
					{icon}
					<span className="hidden xl:inline">{label}</span>
				</Button>
			</TooltipTrigger>
			<TooltipContent>{hint}</TooltipContent>
		</Tooltip>
	);
}

/** Always visible, with what will be generated and the ways to take it */
export function GenerateBar({ pending, onPreview, onShare, onSaveConfig, onDebug }: Props) {
	const t = useTranslations("Generator.Submit");
	const { control } = useFormContext<GeneratorFormDataType>();
	const values = useWatch({ control });
	const { nestVersion, moduleFormat, nodeVersion, mainType = "fastify", packageManager } = values;
	const { modules = [], docker, logger, linterFormatter, testRunner } = values;
	const count = modules.length + [docker, logger, linterFormatter, testRunner].filter(Boolean).length;
	const isBusy = pending !== null;

	const stack = [
		`NestJS ${nestVersion}`,
		moduleFormat === "esm" ? "ESM" : "CommonJS",
		`Node.js ${nodeVersion}`,
		mainTypeLabels[mainType],
		packageManager
	];

	return (
		<div className="border-border bg-card/95 sticky bottom-0 z-40 border-t px-3 py-3 backdrop-blur-sm md:px-4 lg:px-6 2xl:px-10">
			<div className="mx-auto flex max-w-[2560px] items-center justify-between gap-3">
				<div className="hidden min-w-0 md:block">
					<p className="truncate text-sm font-medium">{stack.join(" · ")}</p>
					<p className="text-muted-foreground text-xs">{t("summary", { count })}</p>
				</div>

				<div className="flex flex-1 items-center justify-end gap-2">
					{onDebug && (
						<SecondaryAction
							label="Debug"
							hint="Debug"
							icon={<Bug aria-hidden />}
							disabled={isBusy}
							onClick={onDebug}
						/>
					)}
					<SecondaryAction
						label={t("share")}
						hint={t("shareHint")}
						icon={<Link2 aria-hidden />}
						disabled={isBusy}
						onClick={onShare}
					/>
					<SecondaryAction
						label={t("config")}
						hint={t("configHint")}
						icon={pending === "config" ? <Spinner /> : <Save aria-hidden />}
						disabled={isBusy}
						onClick={onSaveConfig}
					/>
					<SecondaryAction
						label={t("preview")}
						hint={t("previewHint")}
						icon={pending === "preview" ? <Spinner /> : <Eye aria-hidden />}
						disabled={isBusy}
						onClick={onPreview}
					/>
					<Button type="submit" size="lg" className="flex-1 cursor-pointer md:flex-none" disabled={isBusy}>
						{pending === "project" ? <Spinner /> : <Rocket aria-hidden />}
						{pending === "project" ? t("generating") : t("project")}
					</Button>
				</div>
			</div>
		</div>
	);
}
