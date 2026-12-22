"use client";

import { Rocket, Search } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SiGithub } from "react-icons/si";
import { ApiStatus } from "./api-status";
import { Brand } from "./brand";
import { ChangeLanguage } from "./change-language";
import { ToggleTheme } from "./toggle-theme";
import { Button, Kbd, Spinner } from "./ui";

interface Props {
	onSearch: () => void;
	isGenerating: boolean;
	isBusy: boolean;
}

/** Floating bar of the page; the generate button submits the form around it */
export function Header({ onSearch, isGenerating, isBusy }: Props) {
	const t = useTranslations();

	return (
		<header className="panel enter-0 sticky top-3 z-50 flex h-16 items-center gap-3 px-3 sm:px-5">
			<a href="#top" className="focus-visible:ring-ring/50 shrink-0 rounded-md outline-none focus-visible:ring-[3px]">
				<Brand title={t("Header.title")} />
			</a>

			<div className="flex flex-1 justify-center">
				<button
					type="button"
					onClick={onSearch}
					className="hover:border-border-strong text-muted-foreground focus-visible:ring-ring/50 hidden h-10 w-full max-w-80 cursor-pointer items-center gap-2.5 rounded-full border px-4 text-sm transition-colors outline-none focus-visible:ring-[3px] md:flex">
					<Search aria-hidden className="size-4" />
					<span className="flex-1 text-left">{t("Generator.Search.trigger")}</span>
					<Kbd keys={["mod", "K"]} />
				</button>
			</div>

			<div className="flex items-center">
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="md:hidden"
					aria-label={t("Generator.Search.trigger")}
					onClick={onSearch}>
					<Search />
				</Button>
				<ApiStatus />
				<Button asChild variant="ghost" size="icon" className="hidden sm:inline-flex">
					<Link
						href="https://github.com/NedcloarBR/nestjs-initializr"
						target="_blank"
						rel="noopener noreferrer"
						aria-label="GitHub">
						<SiGithub />
					</Link>
				</Button>
				<ToggleTheme />
				<ChangeLanguage />
				<span aria-hidden className="bg-border-strong mx-2 hidden h-5 w-px sm:block" />
				<Button type="submit" disabled={isBusy} className="h-10 px-3 sm:px-4">
					{isGenerating ? <Spinner /> : <Rocket aria-hidden />}
					<span className="hidden sm:inline">
						{isGenerating ? t("Generator.Submit.generating") : t("Generator.Submit.project")}
					</span>
					<Kbd keys={["mod", "enter"]} className="hidden lg:inline-flex [&_kbd]:border-white/35 [&_kbd]:bg-white/10" />
				</Button>
			</div>
		</header>
	);
}
