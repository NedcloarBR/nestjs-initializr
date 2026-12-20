"use client";

import { HistoryIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger
} from "@/components/ui";
import type { ConfigStructure } from "@/types/config";
import { clearRecentHistory, getRecentHistory } from "@/utils/history";

interface Props {
	loadData: (data: ConfigStructure) => void;
}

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
				<Button type="button" className="cursor-pointer" size="sm" variant="ghost">
					<HistoryIcon aria-hidden />
					{t("title")}
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{t("title")}</DialogTitle>
					<DialogDescription>{t("description")}</DialogDescription>
				</DialogHeader>
				{recentHistory.length > 0 ? (
					<ul className="max-h-[50dvh] space-y-2 overflow-y-auto">
						{recentHistory.map((item) => (
							<li key={JSON.stringify(item)}>
								<button
									type="button"
									onClick={() => handleLoad(item)}
									className="border-border hover:border-primary/60 focus-visible:ring-ring/50 w-full cursor-pointer rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-[3px]">
									<span className="block text-sm font-semibold break-words">{item.packageJson.name}</span>
									<span className="text-muted-foreground block text-xs">
										{[`NestJS ${item.nestVersion ?? "11"}`, item.mainType, ...item.modules].join(" · ")}
									</span>
								</button>
							</li>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-sm">{t("empty")}</p>
				)}
				{recentHistory.length > 0 && (
					<DialogFooter>
						<Button type="button" className="cursor-pointer" size="sm" variant="outline" onClick={handleClear}>
							<Trash2Icon aria-hidden />
							{t("clear")}
						</Button>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	);
}
