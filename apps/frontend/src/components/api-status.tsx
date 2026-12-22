"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type HealthResponse = { status?: string; [k: string]: unknown };

function isAbortError(err: unknown): boolean {
	return err instanceof Error && err.name === "AbortError";
}

function getStatusIndicatorClass(loading: boolean, status: string | null): string {
	if (loading) return "size-2 animate-pulse rounded-full bg-muted-foreground";
	if (status === "ok") return "size-2 rounded-full bg-success";
	return "size-2 rounded-full bg-destructive";
}

export function ApiStatus({ pollIntervalMs = 15000 }: { pollIntervalMs?: number }) {
	const t = useTranslations("ApiStatus");
	const [loading, setLoading] = useState(true);
	const [status, setStatus] = useState<string | null>(null);
	const [details, setDetails] = useState<HealthResponse | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [lastChecked, setLastChecked] = useState<string | null>(null);
	const [isHovered, setIsHovered] = useState(false);
	const rootRef = useRef<HTMLDivElement | null>(null);
	const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

	const handleMouseEnter = () => {
		if (hoverTimeoutRef.current) {
			clearTimeout(hoverTimeoutRef.current);
			hoverTimeoutRef.current = null;
		}
		setIsHovered(true);
	};

	const handleMouseLeave = () => {
		hoverTimeoutRef.current = setTimeout(() => {
			setIsHovered(false);
		}, 100);
	};

	useEffect(() => {
		let mounted = true;
		const controller = new AbortController();

		async function handleSuccess(json: HealthResponse) {
			setStatus((json && (json.status as string)) || "ok");
			setDetails(json);
		}

		async function handleError(err: unknown) {
			if (isAbortError(err)) return;
			setStatus("down");
			setError(err instanceof Error ? err.message : String(err));
			setDetails(null);
		}

		async function handleResponse(res: Response) {
			if (!mounted) return;
			if (!res.ok) {
				setStatus("down");
				setError(`HTTP ${res.status}`);
				setDetails(null);
				return;
			}
			const json = (await res.json()) as HealthResponse;
			await handleSuccess(json);
		}

		async function fetchOnce() {
			try {
				const res = await fetch("/api/health", { signal: controller.signal, cache: "no-store" });
				await handleResponse(res);
			} catch (err) {
				await handleError(err);
			} finally {
				if (mounted) {
					setLoading(false);
					setLastChecked(new Date().toISOString());
				}
			}
		}

		fetchOnce();
		const iv = setInterval(fetchOnce, pollIntervalMs);
		return () => {
			mounted = false;
			controller.abort();
			clearInterval(iv);
			if (hoverTimeoutRef.current) {
				clearTimeout(hoverTimeoutRef.current);
			}
		};
	}, [pollIntervalMs]);

	const indicatorClass = getStatusIndicatorClass(loading, status);

	const formatDate = (isoString: string | null) => {
		if (!isoString) return "-";
		const date = new Date(isoString);
		return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
	};

	const getStatusLabel = () => {
		if (loading) return t("statusValues.checking");
		if (error) return t("statusValues.error");
		if (status === "ok") return t("statusValues.ok");
		return t("statusValues.unknown");
	};

	const getShortLabel = () => {
		if (loading) return t("short.checking");
		return status === "ok" && !error ? t("short.ok") : t("short.down");
	};

	const getAriaLabel = () => {
		const statusLabel = loading ? t("statusValues.checking") : (status ?? t("statusValues.unknown"));
		return t("ariaLabel", { status: statusLabel });
	};

	return (
		<div ref={rootRef} className="group relative inline-flex items-center">
			<button
				type="button"
				className="hover:bg-accent focus-visible:ring-ring/50 flex h-9 cursor-help items-center gap-2 rounded-md px-2.5 text-sm outline-none focus-visible:ring-[3px]"
				aria-label={getAriaLabel()}
				onMouseEnter={handleMouseEnter}
				onMouseLeave={handleMouseLeave}
				onFocus={handleMouseEnter}
				onBlur={handleMouseLeave}>
				<span className={indicatorClass} />
				<span className="text-muted-foreground hidden sm:inline">{getShortLabel()}</span>
			</button>

			{isHovered && (
				<div
					className="fade-in slide-in-from-top-1 animate-in absolute top-full right-0 z-50 mt-2 w-64 origin-top-right duration-200"
					role="tooltip"
					onMouseEnter={handleMouseEnter}
					onMouseLeave={handleMouseLeave}>
					<div className="border-border bg-popover text-popover-foreground rounded-lg border p-3 shadow-lg">
						<div className="mb-2 flex items-center gap-2">
							<span className={indicatorClass} />
							<span className="text-sm font-semibold">{t("title")}</span>
						</div>

						<div className="space-y-2 text-sm">
							<div className="flex justify-between">
								<span className="text-muted-foreground">{t("status")}</span>
								<span className={cn("font-medium", error ? "text-destructive" : status === "ok" ? "text-success" : "")}>
									{getStatusLabel()}
								</span>
							</div>

							{error && (
								<div className="flex justify-between">
									<span className="text-muted-foreground">{t("error")}</span>
									<span className="text-destructive font-medium">{error}</span>
								</div>
							)}

							<div className="flex justify-between">
								<span className="text-muted-foreground">{t("lastChecked")}</span>
								<span className="tabular-nums">{formatDate(lastChecked)}</span>
							</div>

							<div className="border-border border-t pt-2">
								<span className="text-muted-foreground text-xs">
									{t("autoRefresh", { seconds: Math.round(pollIntervalMs / 1000) })}
								</span>
							</div>

							{details && status === "ok" && (
								<details className="border-border border-t pt-2">
									<summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
										{t("technicalDetails")}
									</summary>
									<pre className="bg-muted mt-2 max-h-32 overflow-auto rounded p-2 font-mono text-[10px]">
										{JSON.stringify(details, null, 2)}
									</pre>
								</details>
							)}
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
