import "@/styles/global.css";
import "flag-icons/css/flag-icons.css";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Toaster } from "@/components/ui";
import { TooltipProvider } from "@/components/ui/tooltip";
import { materialIcons, sourceSans } from "@/fonts";
import { routing } from "@/lib/i18n/routing";
import { ThemeProvider } from "@/providers/theme-provider";

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
	const params = await props.params;
	const { locale } = params;

	const t = await getTranslations({ locale, namespace: "Metadata" });

	return {
		title: t("Home.title"),
		description: t("Home.description")
	};
}

// biome-ignore lint/style/noDefaultExport: <>
export default async function LocaleLayout(props: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
	const params = await props.params;

	const { locale } = params;

	const { children } = props;

	if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
		notFound();
	}

	const messages = await getMessages({ locale });

	return (
		<html lang={locale} suppressHydrationWarning={true} className={`${sourceSans.variable} ${materialIcons.variable}`}>
			<body className="bg-nest-background dark:bg-nest-background">
				<ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange={true}>
					<NextIntlClientProvider messages={messages}>
						<TooltipProvider>
							<main className="m-0 h-screen p-0 font-medium">
								{children}
								<Toaster position="top-center" />
							</main>
						</TooltipProvider>
					</NextIntlClientProvider>
				</ThemeProvider>
			</body>
		</html>
	);
}
