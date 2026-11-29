import type { LinterFormatter } from "../../../../../constants/linter-formatters.js";
/**
 * Husky templates - Generates Git hooks configuration with lint-staged and commitlint
 */

export function huskyHooksTemplates(packageManager: "npm" | "yarn" | "pnpm") {
	const runner = packageManager === "npm" ? "npx" : packageManager;

	return {
		preCommit: {
			name: "pre-commit",
			path: ".husky",
			content: `${runner} lint-staged`
		},
		commitMsg: {
			name: "commit-msg",
			path: ".husky",
			content: `${runner} commitlint --config .commitlintrc.json --edit $HUSKY_GIT_PARAMS`
		}
	};
}

const ESLINT_PRETTIER_LINT_STAGED = `
{
  "*.{js,ts,jsx,tsx}": [
    "eslint --fix",
    "prettier --write"
  ],
  "*.{json,md,yml,yaml}": [
    "prettier --write"
  ]
}
`;

const OXLINT_PRETTIER_LINT_STAGED = `
{
  "*.{js,ts,jsx,tsx}": [
    "oxlint --type-aware --fix",
    "prettier --write"
  ],
  "*.{json,md,yml,yaml}": [
    "prettier --write"
  ]
}
`;

const lintStagedConfigs: Record<LinterFormatter, string> = {
	biome: `
{
  "*.{js,ts,cjs,mjs,d.cts,d.mts,jsx,tsx,json,jsonc}": [
    "biome check --write --no-errors-on-unmatched --files-ignore-unknown=true"
  ]
}
`,
	"eslint-prettier": ESLINT_PRETTIER_LINT_STAGED,
	"oxlint-prettier": OXLINT_PRETTIER_LINT_STAGED
};

export function huskyConfigTemplates(linterFormatter: LinterFormatter | undefined) {
	return {
		commitlint: {
			name: ".commitlintrc.json",
			path: "",
			content: `
{
  "extends": ["@commitlint/config-angular"],
  "rules": {
    "subject-case": [2, "always", ["sentence-case", "start-case", "pascal-case", "upper-case", "lower-case"]],
    "type-enum": [
      2,
      "always",
      ["build", "chore", "ci", "docs", "feat", "fix", "perf", "refactor", "revert", "style", "test", "types"]
    ]
  }
}
`.trim()
		},
		lintStaged: {
			name: ".lintstagedrc",
			path: "",
			content: lintStagedConfigs[linterFormatter ?? "eslint-prettier"].trim()
		}
	};
}
