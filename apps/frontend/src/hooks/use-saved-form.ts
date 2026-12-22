import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { moveLegacyLogger } from "@/constants/loggers";
import { generatorFormSchema } from "@/forms/generator-form-schema";
import { configToForm } from "@/lib/config-to-form";
import { readShareLink } from "@/lib/share-link";
import type { ConfigStructure } from "@/types/config";
import type { GeneratorFormDataType, GeneratorFormInputType } from "@/types/form";
import { getDraft, saveDraft } from "@/utils/draft";

const SAVE_DELAY_MS = 400;

/**
 * Fills the form from a share link or from the last visit, and keeps what is being edited for the next one.
 * Returns the function that loads a config, whose content is validated first.
 */
export function useSavedForm(form: UseFormReturn<GeneratorFormInputType, unknown, GeneratorFormDataType>) {
	const t = useTranslations("Generator");
	const isRestored = useRef(false);

	const loadConfig = useCallback(
		(readConfig: () => unknown): void => {
			try {
				form.reset(generatorFormSchema(t).parse(configToForm(readConfig() as ConfigStructure)));
				toast.success(t("Saved.loaded"));
			} catch {
				toast.error(t("Saved.invalid"));
			}
		},
		[form, t]
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: only the first render restores the form
	useEffect(() => {
		if (isRestored.current) return;
		isRestored.current = true;

		const { hash, pathname, search } = window.location;
		if (hash.startsWith("#config=")) {
			// The toaster only listens after this first render
			setTimeout(() => loadConfig(() => readShareLink(hash)));
			window.history.replaceState(null, "", `${pathname}${search}`);
			return;
		}
		const saved = getDraft();
		if (!saved) return;
		const draft = generatorFormSchema(t).safeParse(moveLegacyLogger(saved));
		if (draft.success) form.reset(draft.data);
	}, []);

	useEffect(() => {
		let timeout: ReturnType<typeof setTimeout>;
		const subscription = form.watch((values) => {
			clearTimeout(timeout);
			timeout = setTimeout(() => saveDraft(values), SAVE_DELAY_MS);
		});
		return () => {
			clearTimeout(timeout);
			subscription.unsubscribe();
		};
	}, [form]);

	return loadConfig;
}
