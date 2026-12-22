//@ts-check
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

// Builds without the variable (e.g. CI) would otherwise emit an invalid "undefined/api" rewrite
const backendUrl = process.env.BACKEND_INTERNAL_URL || "http://localhost:9901";

/**
 * @type {import("next").NextConfig}
 **/
const nextConfig = {
	output: "standalone",
	eslint: {
		ignoreDuringBuilds: true
	},
	trailingSlash: false,
	poweredByHeader: false,
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }
				]
			}
		];
	},
	async rewrites() {
		return [
			{
				source: "/api/:path*",
				destination: `${backendUrl}/api/:path*`
			}
		];
	}
};

// biome-ignore lint/style/noDefaultExport: Next.js loads the config from the default export
export default withNextIntl(nextConfig);
