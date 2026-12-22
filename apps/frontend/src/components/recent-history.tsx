"use client";

import { ArrowRight, HistoryIcon, Trash2Icon, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
	Button,
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
	Icon,
	Tooltip,
	TooltipContent,
	TooltipTrigger
} from "@/components/ui";
import { getModuleIconType, getModuleTitle, isModuleName, normalizeModuleNames } from "@/constants/modules";
import { mainTypeLabels } from "@/constants/nest-versions";
import type { ConfigStructure } from "@/types/config";
import { clearRecentHistory, getRecentHistory } from "@/utils/history";

/** Module icons shown per project before the rest becomes a count */
const VISIBLE_ICONS = 12;

interface Props {
	loadData: (data: ConfigStructure) => void;
}

function Stack({ item }: { item: ConfigStructure }) {
	const facts = [
		`NestJS ${item.nestVersion ?? "11"}`,
		mainTypeLabels[item.mainType] ?? item.mainType,
		`Node.js ${item.packageJson.nodeVersion}`,
		item.packageManager
	];
	return (
		<span className="flex flex-wrap gap-1">
			{facts.map((fact) => (
				<span key={fact} className="bg-accent text-heading rounded-md px-1.5 py-0.5 text-[11px] font-semibold">
					{fact}
				</span>
			))}
		</span>
	);
}

function ModuleIcons({ names }: { names: string[] }) {
	const t = useTranslations("RecentHistory");
	const known = normalizeModuleNames(names).filter(isModuleName);
	if (known.length === 0) return <span className="text-muted-foreground text-xs">{t("noModules")}</span>;
	const hidden = known.length - VISIBLE_ICONS;
	return (
		<span className="flex flex-wrap items-center gap-1">
			{known.slice(0, VISIBLE_ICONS).map((name) => (
				<Tooltip key={name}>
					<TooltipTrigger asChild>
						<span className="bg-background/70 grid size-6 place-items-center rounded-md border">
							<Icon
								name={name}
								iconType={getModuleIconType(name)}
								subfolder="modules"
								className="size-3.5 object-contain"
							/>
						</span>
					</TooltipTrigger>
					<TooltipContent>{getModuleTitle(name)}</TooltipContent>
				</Tooltip>
			))}
			{hidden > 0 && <span className="text-muted-foreground pl-1 text-xs font-semibold">+{hidden}</span>}
		</span>
	);
}

/** Projects generated in this browser, to start again from one of them */
export function RecentHistory({ loadData }: Props) {
	const t = useTranslations("RecentHistory");
	const [isOpen, setIsOpen] = useState(false);
	const [recentHistory, setRecentHistory] = useState<ConfigStructure[]>([]);

	function handleOpenChange(isOpening: boolean) {
		if (isOpening) setRecentHistory(getRecentHistory().reverse());
		setIsOpen(isOpening);
	}

	function handleClear() {
		clearRecentHistory();
		setRecentHistory([]);
	}

	function handleLoad(item: ConfigStructure) {
		loadData(item);
		setIsOpen(false);
	}

	return (
		<Dialog open={isOpen} onOpenChange={handleOpenChange}>
			<DialogTrigger asChild>
				<Button type="button" size="sm" variant="ghost">
					<HistoryIcon aria-hidden />
					{t("title")}
				</Button>
			</DialogTrigger>
			<DialogContent showClose={false} className="flex max-h-[80dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
				<header className="flex items-center gap-3 border-b px-5 py-4">
					<span className="bg-primary-gradient shadow-btn grid size-9 shrink-0 place-items-center rounded-[10px] text-white">
						<HistoryIcon aria-hidden className="size-4.5" />
					</span>
					<div className="min-w-0 flex-1">
						<DialogTitle className="text-base">{t("title")}</DialogTitle>
						<DialogDescription className="text-[13px]">{t("description")}</DialogDescription>
					</div>
					<DialogClose asChild>
						<Button type="button" variant="ghost" size="icon" aria-label={t("close")}>
							<X />
						</Button>
					</DialogClose>
				</header>

				{recentHistory.length > 0 ? (
					<ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
						{recentHistory.map((item) => (
							<li key={JSON.stringify(item)}>
								<button
									type="button"
									onClick={() => handleLoad(item)}
									className="group/item bg-card/70 hover:border-primary/60 focus-visible:ring-ring/50 flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-[3px]">
									<span className="min-w-0 flex-1 space-y-2">
										<span className="text-heading block font-mono text-sm font-semibold break-words">
											{item.packageJson.name}
										</span>
										<Stack item={item} />
										<ModuleIcons names={item.modules} />
									</span>
									<span className="text-brand flex shrink-0 items-center gap-1 pt-0.5 text-xs font-semibold opacity-0 transition-opacity group-hover/item:opacity-100 group-focus-visible/item:opacity-100">
										{t("load")}
										<ArrowRight aria-hidden className="size-3.5" />
									</span>
								</button>
							</li>
						))}
					</ul>
				) : (
					<div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
						<HistoryIcon aria-hidden className="text-muted-foreground size-6" />
						<p className="text-muted-foreground text-sm">{t("empty")}</p>
					</div>
				)}

				{recentHistory.length > 0 && (
					<footer className="flex items-center justify-between gap-3 border-t px-5 py-3">
						<span className="text-muted-foreground text-xs">{t("count", { count: recentHistory.length })}</span>
						<Button type="button" size="sm" variant="ghost" className="hover:text-destructive" onClick={handleClear}>
							<Trash2Icon aria-hidden />
							{t("clear")}
						</Button>
					</footer>
				)}
			</DialogContent>
		</Dialog>
	);
}
