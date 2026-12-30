"use client";

import { Check, CornerDownLeft, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useState } from "react";
import { cn } from "@/lib/utils";
import { type ListItem, useModuleItems, useSelectedNames } from "./module/module-list";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, Icon } from "./ui";
import { Kbd } from "./ui/kbd";

const iconFolders: Record<ListItem["type"], string | undefined> = {
	module: "modules",
	logger: "logger",
	validator: "validator",
	architecture: "architecture",
	linter: "linterFormatter",
	test: "testRunner",
	docker: undefined
};

const HIGHLIGHT_MS = 1600;

/** Brings the card of a module into view and puts the focus on its switch */
function revealCard(name: string) {
	const id = `module-${name}`;
	const card = document.querySelector<HTMLElement>(`[data-card="${id}"]`);
	if (!card) return;
	card.scrollIntoView({ block: "center", behavior: "smooth" });
	card.dataset.highlight = "true";
	document.getElementById(id)?.focus({ preventScroll: true });
	setTimeout(() => {
		card.dataset.highlight = "false";
	}, HIGHLIGHT_MS);
}

interface Props {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
}

/** Finds a module by name or by what it does, like the search of a documentation site */
export function ModuleSearch({ isOpen, onOpenChange }: Props) {
	const tDialog = useTranslations("Dialog");
	const t = useTranslations("Generator");
	const { items } = useModuleItems();
	const selectedNames = useSelectedNames();
	const [term, setTerm] = useState("");
	const [active, setActive] = useState(0);

	const search = term.trim().toLowerCase();
	const results = items.filter(({ name, title, description }) =>
		[name, title, description].some((text) => text.toLowerCase().includes(search))
	);

	function close(open: boolean) {
		onOpenChange(open);
		if (!open) {
			setTerm("");
			setActive(0);
		}
	}

	function choose(item: ListItem) {
		close(false);
		// The dialog gives the focus back to its trigger when it closes; the card takes it after that
		setTimeout(() => revealCard(item.name), 50);
	}

	function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			const step = event.key === "ArrowDown" ? 1 : -1;
			setActive((index) => (index + step + results.length) % Math.max(results.length, 1));
		}
		if (event.key === "Enter" && results[active]) {
			event.preventDefault();
			choose(results[active]);
		}
	}

	return (
		<Dialog open={isOpen} onOpenChange={close}>
			<DialogContent className="top-[12dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl" showClose={false}>
				<DialogTitle className="sr-only">{t("Search.trigger")}</DialogTitle>
				<DialogDescription className="sr-only">{t("Search.help")}</DialogDescription>
				<div className="flex items-center gap-3 border-b px-4">
					<Search aria-hidden className="text-muted-foreground size-4 shrink-0" />
					<input
						autoFocus
						value={term}
						onChange={(event) => {
							setTerm(event.target.value);
							setActive(0);
						}}
						onKeyDown={onKeyDown}
						placeholder={t("Search.placeholder")}
						aria-label={t("Search.trigger")}
						aria-controls="module-search-results"
						aria-activedescendant={results[active] ? `module-search-${results[active].name}` : undefined}
						className="text-heading placeholder:text-muted-foreground h-14 flex-1 bg-transparent text-base outline-none"
					/>
					<DialogClose
						aria-label={tDialog("close")}
						className="text-muted-foreground hover:text-heading focus-visible:ring-ring/50 cursor-pointer rounded-md transition-colors outline-none focus-visible:ring-[3px]">
						<Kbd keys={["Esc"]} />
					</DialogClose>
				</div>
				<div id="module-search-results" role="listbox" className="max-h-[min(60dvh,28rem)] overflow-y-auto p-2">
					{results.length === 0 && (
						<p className="text-muted-foreground px-3 py-8 text-center text-sm">{t("Filter.noResults")}</p>
					)}
					{results.map((item, index) => {
						const isSelected = selectedNames.has(item.name);
						return (
							<div
								key={item.name}
								id={`module-search-${item.name}`}
								role="option"
								tabIndex={-1}
								aria-selected={index === active}
								onMouseEnter={() => setActive(index)}
								onClick={() => choose(item)}
								onKeyDown={() => undefined}
								className={cn(
									"flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
									index === active && "bg-active"
								)}>
								<Icon
									name={item.name}
									iconType={item.iconType}
									subfolder={iconFolders[item.type]}
									className="size-6 shrink-0 object-contain"
								/>
								<span className="min-w-0 flex-1">
									<span
										className={cn(
											"block truncate text-sm font-bold",
											index === active ? "text-brand" : "text-heading"
										)}>
										{item.title}
									</span>
									<span className="text-muted-foreground block truncate text-xs">
										{t(`Filter.categories.${item.category}`)}
									</span>
								</span>
								{isSelected && <Check aria-label={t("Search.selected")} className="text-brand size-4 shrink-0" />}
								{index === active && <CornerDownLeft aria-hidden className="text-muted-foreground size-4 shrink-0" />}
							</div>
						);
					})}
				</div>
			</DialogContent>
		</Dialog>
	);
}
