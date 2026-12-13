import type { ConfigStructure } from "@/types/config";

const SHARE_PREFIX = "#config=";

/** The config travels in the URL fragment, which browsers never send to the server */
export function createShareLink(config: ConfigStructure, pageUrl: string): string {
	const bytes = new TextEncoder().encode(JSON.stringify(config));
	const base64 = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
	const encoded = base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
	return `${pageUrl.split("#")[0]}${SHARE_PREFIX}${encoded}`;
}

/** Content of a share link, still to be validated; undefined when the URL has none */
export function readShareLink(hash: string): unknown {
	if (!hash.startsWith(SHARE_PREFIX)) return undefined;
	const base64 = hash.slice(SHARE_PREFIX.length).replaceAll("-", "+").replaceAll("_", "/");
	const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
	return JSON.parse(new TextDecoder().decode(bytes));
}
