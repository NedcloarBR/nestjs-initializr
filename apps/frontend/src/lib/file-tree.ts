export interface FileNode {
	name: string;
	path: string;
	/** Absent in files */
	children?: FileNode[];
}

const byFolderThenName = (a: FileNode, b: FileNode) =>
	Number(Boolean(b.children)) - Number(Boolean(a.children)) || a.name.localeCompare(b.name);

/** Nests paths such as "src/main.ts", folders first */
export function buildFileTree(paths: string[], parent = ""): FileNode[] {
	const groups = new Map<string, string[]>();
	for (const path of paths) {
		const [name, ...rest] = path.split("/");
		groups.set(name, [...(groups.get(name) ?? []), ...(rest.length > 0 ? [rest.join("/")] : [])]);
	}
	return [...groups]
		.map(([name, inner]) => {
			const path = `${parent}${name}`;
			return inner.length > 0 ? { name, path, children: buildFileTree(inner, `${path}/`) } : { name, path };
		})
		.sort(byFolderThenName);
}
