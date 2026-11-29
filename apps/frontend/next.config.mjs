//@ts-check
import { composePlugins, withNx } from "@nx/next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

// Builds without the variable (e.g. CI) would otherwise emit an invalid "undefined/api" rewrite
const backendUrl = process.env.BACKEND_INTERNAL_URL || "http://localhost:9901";

/**
 * @type {import("@nx/next/plugins/with-nx").WithNxOptions}
 **/
const nextConfig = {
	output: "standalone",
	eslint: {
		ignoreDuringBuilds: true
	},
	trailingSlash: false,
	async rewrites() {
		return [
			{
				source: "/api/:path*",
				destination: `${backendUrl}/api/:path*`
			}
		];
	}
};

const plugins = [
	// Add more Next.js plugins to this list if needed.
	withNx,
	withNextIntl
];

// biome-ignore lint/style/noDefaultExport: Next.js loads the config from the default export
export default composePlugins(...plugins)(nextConfig);
