"use client";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { packageManagers } from "@/constants";
import { cn } from "@/lib/utils";
import type { GeneratorFormInputType } from "@/types/form";
import { Button, Icon } from "./ui";

const COPIED_MS = 1500;

/** Folder of the project: the package name without its scope */
function folderOf(projectName: string | undefined): string {
	const name = projectName?.split("/").pop()?.trim();
	return name || "project";
}

function commandsFor(packageManager: string, folder: string): string[] {
	const run = packageManager === "npm" ? "npm run" : packageManager;
	return [`unzip project.zip -d ${folder}`, `cd ${folder}`, `${packageManager} install`, `${run} start:dev`];
}

/** How to run the downloaded project; each tab also chooses the package manager of the project */
export function ProjectTerminal() {
	const t = useTranslations("Generator.Terminal");
	const { control, setValue } = useFormContext<GeneratorFormInputType>();
	const [projectName, packageManager = "npm"] = useWatch({ control, name: ["projectName", "packageManager"] });
	const [copied, setCopied] = useState(false);
	const commands = commandsFor(packageManager, folderOf(projectName));
	const tabs = useRef<HTMLFieldSetElement>(null);
	const [underline, setUnderline] = useState<{ left: number; width: number } | null>(null);

	useLayoutEffect(() => {
		const tab = tabs.current?.querySelector<HTMLElement>(`label:has(input[value="${packageManager}"])`);
		if (tab) setUnderline({ left: tab.offsetLeft, width: tab.offsetWidth });
	}, [packageManager]);

	async function copy() {
		await navigator.clipboard.writeText(commands.join("\n"));
		setCopied(true);
		setTimeout(() => setCopied(false), COPIED_MS);
	}

	return (
		<div className="bg-code overflow-hidden rounded-xl border text-[#f7f7f7]">
			<div className="flex items-center justify-between border-b border-white/10 pr-1.5">
				<fieldset ref={tabs} className="relative flex">
					<legend className="sr-only">{t("packageManager")}</legend>
					{underline && (
						<span
							aria-hidden
							style={{ translate: `${underline.left}px 0`, width: underline.width }}
							className="bg-primary-gradient ease-out-quint absolute bottom-0 left-0 h-0.5 rounded-full transition-[translate,width] duration-400"
						/>
					)}
					{packageManagers.map((value) => (
						<label
							key={value}
							className={cn(
								"has-focus-visible:ring-ring/50 flex cursor-pointer items-center gap-1.5 px-3 py-2.5 text-[13px] font-semibold transition-colors duration-300 has-focus-visible:ring-[3px] has-focus-visible:ring-inset",
								value === packageManager ? "text-white" : "text-white/55 hover:text-white"
							)}>
							<input
								type="radio"
								name="terminal-package-manager"
								value={value}
								className="sr-only"
								checked={value === packageManager}
								onChange={() => setValue("packageManager", value, { shouldDirty: true })}
							/>
							<Icon name={value} iconType="svg" subfolder="packageManagers" className="size-3.5" />
							{value}
						</label>
					))}
				</fieldset>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8 text-white/70 hover:bg-white/10 hover:text-white"
					aria-label={copied ? t("copied") : t("copy")}
					onClick={copy}>
					{copied ? <Check key="copied" className="animate-pop text-success" /> : <Copy key="copy" />}
				</Button>
			</div>
			<pre className="overflow-x-auto px-4 py-2.5 font-mono text-[13.5px] leading-[1.6]">
				{commands.map((command, line) => (
					<div key={command} className="animate-swap" style={{ animationDelay: `${line * 40}ms` }}>
						<span aria-hidden className="text-white/40 select-none">
							${" "}
						</span>
						{command}
						{line === commands.length - 1 && (
							<span
								aria-hidden
								className="bg-primary animate-blink ml-1 inline-block h-[1.1em] w-[0.55ch] translate-y-[0.2em]"
							/>
						)}
					</div>
				))}
			</pre>
		</div>
	);
}
