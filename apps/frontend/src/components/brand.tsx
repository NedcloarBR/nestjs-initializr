import { cn } from "@/lib/utils";

/** The decorator sign that names the tool, followed by the product name */
export function Brand({ title, className }: { title: string; className?: string }) {
	const [first, ...rest] = title.split(" ");
	return (
		<span className={cn("text-heading flex items-center gap-2 text-[17px] leading-none tracking-[-0.01em]", className)}>
			<span
				aria-hidden
				className="bg-primary-gradient shadow-btn grid size-8 place-items-center rounded-[10px] font-mono text-xl leading-none font-bold text-white">
				@
			</span>
			<span className="hidden sm:inline">
				<span className="font-medium">{first}</span>
				{rest.length > 0 && <span className="ml-1 font-extrabold">{rest.join(" ")}</span>}
			</span>
		</span>
	);
}
