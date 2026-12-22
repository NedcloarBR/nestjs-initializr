import localFont from "next/font/local";

/** Variable latin subsets, kept in the repo so builds do not depend on Google Fonts */
export const manrope = localFont({
	src: "../../public/fonts/manrope.woff2",
	weight: "200 800",
	display: "swap",
	variable: "--font-manrope"
});

export const inconsolata = localFont({
	src: "../../public/fonts/inconsolata.woff2",
	weight: "200 900",
	display: "swap",
	variable: "--font-inconsolata"
});
