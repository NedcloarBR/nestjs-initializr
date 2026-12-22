"use client";

import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { Bug, Eye, Link2, RotateCcw, Save, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { GenerateError, generate, preview } from "@/actions";
import { getDebugSession } from "@/actions/debug";
import {
	defaultNestVersion,
	defaultNodeVersion,
	extraFields,
	mainTypeLabels,
	mainTypeNestVersions,
	mainTypes,
	moduleFormats,
	nestVersions,
	nodeVersions
} from "@/constants";
import { defaultArchitecture } from "@/constants/architectures";
import { getModuleTitle } from "@/constants/modules";
import { defaultValidator } from "@/constants/validators";
import { generatorFormSchema } from "@/forms/generator-form-schema";
import { useCompatibilityGuard } from "@/hooks/use-compatibility-guard";
import { useExtraPackages } from "@/hooks/use-extra-packages";
import { useSavedForm } from "@/hooks/use-saved-form";
import { useShortcuts } from "@/hooks/use-shortcut";
import { formToConfig } from "@/lib/form-to-config";
import { createShareLink } from "@/lib/share-link";
import { checkVulnerabilities, type PackageVulnerabilityReport, vulnerableOnly } from "@/lib/vulnerabilities";
import type { GeneratorFormDataType, GeneratorFormInputType } from "@/types/form";
import { DebugModal } from "./debug/debug-modal";
import { ExtraField } from "./extra-field";
import { ExtraPackage } from "./extra-package";
import { GeneratorNav, PROJECT_SECTION_ID } from "./generator-nav";
import { Header } from "./header";
import { Module } from "./module";
import { categorySectionId, MODULE_CATEGORIES, PROJECT_CATEGORIES } from "./module/module-list";
import { ModuleSearch } from "./module-search";
import { OptionPills } from "./option-pills";
import { ProjectFinish } from "./project-finish";
import { ProjectPreview } from "./project-preview";
import { ProjectSummary } from "./project-summary";
import { ProjectTerminal } from "./project-terminal";
import { RecentHistory } from "./recent-history";
import {
	Button,
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	Input,
	Kbd,
	Spinner,
	Tooltip,
	TooltipContent,
	TooltipTrigger
} from "./ui";
import { VulnerabilityDialog } from "./vulnerability-dialog";

const debugEnabled = process.env.NEXT_PUBLIC_DEBUG_ENABLED === "true";

/** What is running, so only its button shows progress */
type PendingAction = "project" | "config" | "preview" | null;

interface IconActionProps {
	label: string;
	icon: React.ReactNode;
	onClick: () => void;
	variant?: "ghost" | "outline";
	disabled?: boolean;
}

function IconAction({ label, icon, onClick, variant = "ghost", disabled }: IconActionProps) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button type="button" variant={variant} size="icon" aria-label={label} disabled={disabled} onClick={onClick}>
					{icon}
				</Button>
			</TooltipTrigger>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}

const railLabel = "text-muted-foreground text-[13px] font-bold tracking-[0.07em] uppercase";

export function GeneratorForm() {
	const t = useTranslations("Generator");
	const defaultValues: GeneratorFormDataType = {
		projectName: t("FormSchema.projectName.default"),
		projectDescription: t("FormSchema.projectDescription.default"),
		nestVersion: defaultNestVersion,
		moduleFormat: "cjs",
		nodeVersion: defaultNodeVersion,
		mainType: "fastify",
		packageManager: "npm",
		modules: [],
		moduleOptions: {},
		extras: ["graceful-shutdown"],
		logger: null,
		validator: defaultValidator,
		architecture: defaultArchitecture,
		linterFormatter: null,
		docker: false,
		testRunner: null,
		extraPackages: []
	};
	const form = useForm<GeneratorFormInputType, unknown, GeneratorFormDataType>({
		resolver: standardSchemaResolver(generatorFormSchema(t)),
		defaultValues
	});
	const loadConfig = useSavedForm(form);
	useCompatibilityGuard(form);

	const fileInput = useRef<HTMLInputElement>(null);
	const [isSearchOpen, setIsSearchOpen] = useState(false);
	const [pending, setPending] = useState<PendingAction>(null);
	const [previewFiles, setPreviewFiles] = useState<Record<string, string> | null>(null);

	const [isOpenExtraPackageModal, setIsOpenExtraPackageModal] = useState(false);
	const { packages, fetchPackages, loading: packagesLoading } = useExtraPackages();
	const [debugSession, setDebugSession] = useState<{ id: string; values: GeneratorFormDataType } | null>(null);
	const [pendingGeneration, setPendingGeneration] = useState<{
		values: GeneratorFormDataType;
		reports: PackageVulnerabilityReport[];
	} | null>(null);

	const [
		nestVersion = defaultNestVersion,
		moduleFormat = "cjs",
		nodeVersion = defaultNodeVersion,
		mainType = "fastify"
	] = useWatch({ control: form.control, name: ["nestVersion", "moduleFormat", "nodeVersion", "mainType"] });

	useEffect(() => {
		if (isOpenExtraPackageModal && packages.length === 0) {
			fetchPackages();
		}
	}, [isOpenExtraPackageModal, packages.length, fetchPackages]);

	/** The generator answers in English for API clients; what the form knows is shown in the user's language */
	function describeRejection(detail: string): string {
		const unknown = /^Unknown modules: (.+)$/.exec(detail);
		if (!unknown) return detail;
		const modules = unknown[1].split(", ").map((name) => getModuleTitle(name));
		return t("Error.unknownModules", { modules: modules.join(", ") });
	}

	async function run(action: Exclude<PendingAction, null>, task: () => Promise<void>) {
		setPending(action);
		try {
			await task();
		} catch (error) {
			if (!(error instanceof GenerateError)) console.error(error);
			const { details, isRateLimited } = error instanceof GenerateError ? error : new GenerateError();
			if (isRateLimited) {
				toast.error(t("Error.rateLimited"));
				return;
			}
			toast.error(details.length > 0 ? t("Error.rejected") : t("Error.Generate"), {
				description: details.map(describeRejection).join(" ")
			});
		} finally {
			setPending(null);
		}
	}

	async function download(values: GeneratorFormDataType) {
		const name = await generate(values, "project");
		const { packageManager } = values;
		toast.success(t("Submit.done", { name }), {
			description: t("Submit.nextSteps", { command: `${packageManager} install` })
		});
	}

	const generateProject = (values: GeneratorFormDataType) =>
		run("project", async () => {
			const reports =
				values.extraPackages.length > 0 ? vulnerableOnly(await checkVulnerabilities(values.extraPackages)) : [];
			if (reports.length > 0) {
				setPendingGeneration({ values, reports });
				return;
			}
			await download(values);
		});

	function generatePending(upgrade: boolean) {
		if (!pendingGeneration) return;
		const { values, reports } = pendingGeneration;
		setPendingGeneration(null);
		const fixes = new Map(upgrade ? reports.map((report) => [report.name, report.recommendedVersion]) : []);
		const extraPackages = values.extraPackages.map((pkg) => ({ ...pkg, version: fixes.get(pkg.name) ?? pkg.version }));
		form.setValue("extraPackages", extraPackages);
		void run("project", () => download({ ...values, extraPackages }));
	}

	const saveConfig = (values: GeneratorFormDataType) =>
		run("config", async () => {
			toast.success(t("Submit.done", { name: await generate(values, "config") }));
		});

	/** Only the last request may fill the preview, and none after it was closed */
	const previewRequest = useRef(0);
	const [isPreviewLoading, setIsPreviewLoading] = useState(false);

	const openPreview = (values: GeneratorFormDataType) =>
		run("preview", async () => {
			const request = ++previewRequest.current;
			setIsPreviewLoading(true);
			try {
				const files = await preview(values);
				if (request === previewRequest.current) setPreviewFiles(files);
			} finally {
				if (request === previewRequest.current) setIsPreviewLoading(false);
			}
		});

	function closePreview() {
		previewRequest.current++;
		setIsPreviewLoading(false);
		setPreviewFiles(null);
	}

	async function share(values: GeneratorFormDataType) {
		try {
			await navigator.clipboard.writeText(createShareLink(formToConfig(values), window.location.href));
			toast.success(t("Submit.shared"));
		} catch {
			toast.error(t("Submit.shareFailed"));
		}
	}

	async function debug(values: GeneratorFormDataType) {
		const id = await getDebugSession();
		if (id) setDebugSession({ id, values });
	}

	async function handleConfigFile(event: ChangeEvent<HTMLInputElement>) {
		const { files } = event.target;
		const content = await files?.[0]?.text();
		event.target.value = "";
		if (content !== undefined) loadConfig(() => JSON.parse(content));
	}

	function handleReset() {
		const previous = form.getValues();
		form.reset(defaultValues);
		toast(t("Saved.reset"), { action: { label: t("Saved.undo"), onClick: () => form.reset(previous) } });
	}

	function showInvalidField() {
		toast.error(t("Error.invalidForm"));
	}

	const nestRequirement = (isAvailable: boolean) => (isAvailable ? undefined : t("Metadata.requiresNest12"));

	const submitProject = form.handleSubmit(generateProject, showInvalidField);
	const submitPreview = form.handleSubmit(openPreview, showInvalidField);
	const isBusy = pending !== null;

	useShortcuts([
		{ key: "k", run: () => setIsSearchOpen(true) },
		{ key: "Enter", run: () => !isBusy && void submitProject() },
		{ key: "Enter", shift: true, run: () => !isBusy && void submitPreview() }
	]);

	return (
		<Form {...form}>
			<form
				noValidate
				onSubmit={submitProject}
				id="top"
				className="mx-auto w-full max-w-[2200px] px-3 pt-3 min-[1800px]:px-6">
				<Header onSearch={() => setIsSearchOpen(true)} isGenerating={pending === "project"} isBusy={isBusy} />

				<div className="mt-3 grid grid-cols-1 gap-x-10 gap-y-12 min-[1800px]:grid-cols-[18rem_minmax(0,1fr)_22rem] min-[1800px]:gap-x-14 lg:grid-cols-[16.5rem_minmax(0,1fr)] xl:grid-cols-[16.5rem_minmax(0,1fr)_19rem]">
					<GeneratorNav
						footer={
							<>
								<RecentHistory loadData={(data) => loadConfig(() => data)} />
								<span className="flex-1" />
								<IconAction
									label={t("ActionsTooltip.loadConfig")}
									icon={<Upload />}
									onClick={() => fileInput.current?.click()}
								/>
								<IconAction label={t("ActionsTooltip.resetConfig")} icon={<RotateCcw />} onClick={handleReset} />
							</>
						}
					/>
					<input
						ref={fileInput}
						className="hidden"
						id="fileUpload"
						type="file"
						accept=".json"
						onChange={handleConfigFile}
					/>

					<main className="min-w-0 space-y-16 pt-6 pb-16 lg:pt-10">
						<section id={PROJECT_SECTION_ID} data-nav-section className="space-y-10">
							<div className="relative space-y-4">
								<div aria-hidden className="bg-dots pointer-events-none absolute -inset-x-10 -top-16 -z-10 h-80" />
								<h1 className="enter-2 text-[2.25rem] leading-[1.1] font-bold tracking-[-0.015em] sm:text-[2.75rem]">
									{t("Page.title")}
								</h1>
								<p className="enter-3 max-w-2xl text-base leading-relaxed">{t("Page.lead")}</p>
							</div>

							<div className="enter-4 space-y-6">
								<div className="space-y-1.5">
									<h2 className="text-2xl font-bold tracking-[-0.01em]">{t("Metadata.title")}</h2>
									<p>{t("Metadata.meta_description")}</p>
								</div>
								<div className="grid gap-5 md:grid-cols-2">
									<FormField
										name="projectName"
										control={form.control}
										render={({ field }) => (
											<FormItem>
												<FormLabel>{t("Metadata.name")}</FormLabel>
												<FormControl>
													<Input {...field} className="font-mono" placeholder={t("FormSchema.projectName.default")} />
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>
									<FormField
										name="projectDescription"
										control={form.control}
										render={({ field }) => (
											<FormItem>
												<FormLabel>{t("Metadata.description")}</FormLabel>
												<FormControl>
													<Input {...field} placeholder={t("Metadata.description")} />
												</FormControl>
											</FormItem>
										)}
									/>
								</div>
								<div className="grid gap-x-8 gap-y-7 md:grid-cols-2">
									<OptionPills
										name="nestVersion"
										label={t("Metadata.nestVersion")}
										hint={t(`Metadata.hints.nestVersion.${nestVersion}`)}
										options={nestVersions.map((value) => ({ value, label: `v${value}` }))}
									/>
									<OptionPills
										name="moduleFormat"
										label={t("Metadata.moduleFormat")}
										hint={t(`Metadata.hints.moduleFormat.${moduleFormat}`)}
										options={moduleFormats.map((value) => ({
											value,
											label: t(`Metadata.moduleFormats.${value}`),
											disabledReason: nestRequirement(value !== "esm" || nestVersion === "12")
										}))}
									/>
									<OptionPills
										name="nodeVersion"
										label={t("Metadata.nodeVersion")}
										hint={t(`Metadata.hints.nodeVersion.${nodeVersion}`)}
										options={nodeVersions.map((value) => ({ value, label: value }))}
									/>
									<OptionPills
										name="mainType"
										label={t("Metadata.mainType")}
										hint={t(`Metadata.hints.mainType.${mainType}`)}
										options={mainTypes.map((value) => ({
											value,
											label: mainTypeLabels[value],
											disabledReason: nestRequirement(mainTypeNestVersions[value].includes(nestVersion))
										}))}
									/>
								</div>
								<fieldset className="space-y-3">
									<legend className="text-heading text-sm font-bold">{t("Extra.title")}</legend>
									<p className="text-muted-foreground -mt-1 text-[0.8125rem]">{t("Extra.help")}</p>
									<ul className="bg-card/70 divide-y overflow-hidden rounded-xl border">
										{extraFields(t).map((extra) => (
											<ExtraField key={extra.name} {...extra} />
										))}
									</ul>
								</fieldset>
							</div>
						</section>

						<Module.List categories={PROJECT_CATEGORIES} />

						<div className="space-y-14">
							<div className="space-y-3 border-t pt-14">
								<h2 className="text-[2rem] leading-tight font-bold tracking-[-0.015em]">{t("Page.modulesTitle")}</h2>
								<p className="max-w-2xl text-base leading-relaxed">{t("Page.modulesLead")}</p>
							</div>
							<Module.List categories={MODULE_CATEGORIES} />
						</div>

						<ProjectFinish
							isGenerating={pending === "project"}
							isPreviewing={pending === "preview"}
							isBusy={isBusy}
							onPreview={submitPreview}
						/>
					</main>

					<aside className="enter-3 flex flex-col pb-16 lg:col-start-2 xl:sticky xl:top-[5.5rem] xl:col-start-auto xl:max-h-[calc(100dvh-6.5rem)] xl:self-start xl:pt-10 xl:pb-0">
						<ProjectSummary
							onShowCategory={(category) =>
								document.getElementById(categorySectionId(category))?.scrollIntoView({ block: "start" })
							}
							onAddPackage={() => setIsOpenExtraPackageModal(true)}
							footer={
								<>
									<h2 className={railLabel}>{t("Terminal.title")}</h2>
									<ProjectTerminal />
									<div className="space-y-2">
										<div className="flex gap-2">
											<Button
												type="button"
												variant="outline"
												className="min-w-0 flex-1 justify-between"
												disabled={isBusy}
												onClick={submitPreview}>
												<span className="flex min-w-0 items-center gap-2">
													{pending === "preview" ? <Spinner /> : <Eye aria-hidden />}
													<span className="truncate">{t("Submit.preview")}</span>
												</span>
												<Kbd keys={["mod", "shift", "enter"]} compact={true} className="shrink-0" />
											</Button>
											<IconAction
												label={t("Submit.share")}
												icon={<Link2 />}
												variant="outline"
												disabled={isBusy}
												onClick={form.handleSubmit(share, showInvalidField)}
											/>
											<IconAction
												label={t("Submit.configShort")}
												icon={pending === "config" ? <Spinner /> : <Save />}
												variant="outline"
												disabled={isBusy}
												onClick={form.handleSubmit(saveConfig, showInvalidField)}
											/>
										</div>

										{debugEnabled && (
											<Button
												type="button"
												variant="ghost"
												className="w-full"
												disabled={isBusy}
												onClick={form.handleSubmit(debug, showInvalidField)}>
												<Bug aria-hidden />
												Debug
											</Button>
										)}
									</div>
								</>
							}
						/>
					</aside>
				</div>
			</form>

			<ModuleSearch isOpen={isSearchOpen} onOpenChange={setIsSearchOpen} />

			<ExtraPackage.Modal
				packages={packages}
				loading={packagesLoading}
				isOpen={isOpenExtraPackageModal}
				onOpenChange={() => setIsOpenExtraPackageModal((prev) => !prev)}
				fetchPackages={fetchPackages}
			/>

			<ProjectPreview
				files={previewFiles}
				isLoading={isPreviewLoading}
				onClose={closePreview}
				onGenerate={() => {
					closePreview();
					void submitProject();
				}}
			/>

			<DebugModal
				debugId={debugSession?.id ?? ""}
				isOpen={debugSession !== null}
				onOpenChange={() => setDebugSession(null)}
				dataToDebug={debugSession?.values ?? defaultValues}
			/>

			<VulnerabilityDialog
				reports={pendingGeneration?.reports ?? []}
				onOpenChange={(open) => !open && setPendingGeneration(null)}
				onUpgradeAndGenerate={() => generatePending(true)}
				onGenerateAnyway={() => generatePending(false)}
			/>
		</Form>
	);
}
