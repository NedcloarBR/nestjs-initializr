---
name: new-plugin
description: Scaffold a new generator plugin for nestjs-initializr. Invoke as /new-plugin <name> to create the plugin file with the correct structure.
disable-model-invocation: true
---

Create a new plugin at:
`apps/backend/src/app/modules/generator/plugins/$ARGUMENTS/$ARGUMENTS.plugin.ts`

The file must follow this structure exactly:

```typescript
import { Injectable } from "@nestjs/common";
import { Plugin } from "../../../../common/decorators/plugin.decorator.js";
import type { GeneratorContext, PluginResult } from "../../../../common/interfaces/index.js";
import { BasePlugin } from "../../core/base-plugin.js";

@Plugin({
  name: "$ARGUMENTS",
  displayName: "<Human-readable name>",
  description: "<What this plugin adds>",
  priority: 100,
  // dependencies: ["config"],  // uncomment if needed
  // conflicts: [],              // uncomment if needed
  // nestVersions: ["11"],        // uncomment if the generated code only works on some NestJS majors
})
@Injectable()
export class <PascalCaseName>Plugin extends BasePlugin {
  public async generate(ctx: GeneratorContext): Promise<PluginResult> {
    // Use this.createFile(), this.addDependency(), this.addScript(), etc.
    // Return collected results via this.result()
    return this.result();
  }
}
```

Rules to follow:
- File name and plugin `name` must match: `<name>.plugin.ts` and `@Plugin({ name: "<name>" })`
- The file is auto-discovered at startup (`core/plugin-loader.ts` imports every `*.plugin.ts` / built `*.plugin.js`) — no manual registration needed
- The backend is native ESM: relative imports need the `.js` extension (`./foo.js`, `./dir/index.js`) and there are no path aliases
- `priority` controls execution order relative to other plugins (higher = runs earlier); `core` is 1000
- Use `this.hasModule("other-plugin-name")` to conditionally adapt output based on user selections
- Use `this.isFastify` / `this.isExpress` / `this.isNode` to generate adapter-specific code (`node` = `@nestjs/platform-node`, NestJS 12 only)
- When templates or packages differ between NestJS majors, use `this.forNestVersion({ "11": ..., "12": ... })` (see the nestwhats and test-runner plugins); `this.isEsm` covers module-format differences. `addPkg`/`addDevPkg` already resolve versions for the selected NestJS major and Node.js version (`constants/packages/version-overrides.ts`)
- Inside template strings (code of the generated project), write imports CommonJS-style (no `.js`, `@/` aliases allowed): ESM output is produced by `core/esm-transformer.ts`
- Use `this.setState` / `this.getState` to share data with other plugins
- To inject into AppModule, set `constants.import`, `constants.importArray`, `constants.importIn` in the returned PluginResult

After creating the file:
1. Check existing plugins in `apps/backend/src/app/modules/generator/plugins/` for patterns
2. Add the plugin name to `ModuleNames` type if it should appear in the frontend selector
3. Run `yarn nx build backend` and `yarn nx test backend` to confirm it compiles and loads
