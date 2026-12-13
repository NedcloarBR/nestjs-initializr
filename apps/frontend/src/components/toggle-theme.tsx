"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { Button } from "./ui";

export function ToggleTheme() {
	const { setTheme, resolvedTheme } = useTheme();
	const t = useTranslations("Header");

	return (
		<Button
			type="button"
			variant="ghost"
			className="cursor-pointer"
			aria-label={t("toggleTheme")}
			onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}>
			<span aria-hidden className="material-icons text-nest-primary-gradient hover:text-black dark:hover:text-white">
				<span className="dark:hidden">dark_mode</span>
				<span className="hidden dark:inline">light_mode</span>
			</span>
		</Button>
	);
}
