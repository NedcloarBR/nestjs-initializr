import { Package } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SiGithub } from "react-icons/si";
import { ApiStatus } from "./api-status";
import { ChangeLanguage } from "./change-language";
import { ToggleTheme } from "./toggle-theme";
import { Button } from "./ui";

export function Header() {
	const t = useTranslations("Header");

	return (
		<header className="border-border bg-card/50 sticky top-0 z-50 border-b backdrop-blur-sm">
			<div className="mx-auto w-full max-w-[2560px] px-4 sm:px-6 lg:px-8 2xl:px-10">
				<div className="flex h-16 items-center justify-between">
					<div className="flex items-center gap-3">
						<div className="bg-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
							<Package className="text-primary-foreground h-5 w-5" />
						</div>
						<div className="flex items-center gap-3">
							<div>
								<h1 className="text-foreground text-lg font-semibold whitespace-nowrap">{t("title")}</h1>
								<p className="text-muted-foreground hidden text-xs sm:block">{t("description")}</p>
							</div>
							<div className="ml-2">
								<ApiStatus />
							</div>
						</div>
					</div>
					<div className="flex items-center sm:gap-2">
						<Button asChild variant="ghost" size="icon" className="cursor-pointer">
							<Link
								href="https://github.com/NedcloarBR/nestjs-initializr"
								target="_blank"
								rel="noopener noreferrer"
								aria-label="GitHub">
								<SiGithub className="size-4 dark:text-white" />
							</Link>
						</Button>
						<ToggleTheme />
						<ChangeLanguage />
					</div>
				</div>
			</div>
		</header>
	);
}
