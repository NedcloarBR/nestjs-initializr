const STORAGE_KEY = "generatorDraft";

export function getDraft(): unknown {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
	} catch {
		return null;
	}
}

export function saveDraft(values: unknown): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
	} catch {
		// Without storage (private mode, quota) the form just starts over next time
	}
}
