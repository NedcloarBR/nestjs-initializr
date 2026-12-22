"use client";

import { Moon, Sun } from "lucide-react";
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
			size="icon"
			aria-label={t("toggleTheme")}
			onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}>
			<Moon aria-hidden className="dark:hidden" />
			<Sun aria-hidden className="hidden dark:block" />
		</Button>
	);
}
