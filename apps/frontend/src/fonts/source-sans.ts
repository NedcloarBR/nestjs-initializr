import localFont from "next/font/local";

/** Variable latin subset, kept in the repo so builds do not depend on Google Fonts */
export const sourceSans = localFont({
	src: "../../public/fonts/source-sans-3.woff2",
	weight: "400 700",
	display: "swap",
	variable: "--font-source-sans"
});
