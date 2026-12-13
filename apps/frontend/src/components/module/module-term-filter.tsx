import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, Input } from "../ui";

interface Props {
	value: string;
	onChange: (value: string) => void;
}

export function ModuleTermFilter({ value, onChange }: Props) {
	const t = useTranslations("Generator.Filter");

	return (
		<div className="relative">
			<Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
				placeholder={t("searchByTerm")}
				aria-label={t("searchByTerm")}
				className="px-9"
			/>
			{value && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="absolute top-1/2 right-1 size-7 -translate-y-1/2 cursor-pointer"
					onClick={() => onChange("")}>
					<X className="size-4" />
					<span className="sr-only">{t("clearFilter")}</span>
				</Button>
			)}
		</div>
	);
}
