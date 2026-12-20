"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui";

export function ChangeLanguage() {
	const t = useTranslations("Languages");
	const router = useRouter();
	const locale = useLocale();

	const changeLanguageHandler = (locale: string) => {
		router.replace(`/${locale}`);
	};

	const Languages = [
		{
			code: "pt-BR",
			flag: "br",
			name: t("pt-BR")
		},
		{
			code: "en-US",
			flag: "us",
			name: t("en-US")
		}
	];

	// biome-ignore lint/suspicious/useIterableCallbackReturn: <>
	const currentLang = Languages.map((lang) => {
		if (locale === lang.code) return <span key={`key_${lang.code}`} className={`fi fi-${lang.flag} size-6`} />;
	});

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild={true}>
				<Button type="button" variant="ghost" className="flex cursor-pointer focus:outline-none">
					{currentLang}
					<span className="sr-only">{t("change")}</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="center">
				{Languages.map((element) => (
					<DropdownMenuItem
						key={`key_${element.code}`}
						onClick={() => changeLanguageHandler(element.code)}
						className="cursor-pointer">
						<div className="flex items-center gap-1">
							<span className={`fi fi-${element.flag}`} />
							<div>{element.name}</div>
						</div>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
