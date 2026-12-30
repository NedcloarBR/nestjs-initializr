# Design system

The frontend (`apps/frontend`) follows the style of the NestJS docs: floating panels on a warm black page, the NestJS red as the only accent and a faint red glow. This file is the rule for anything new in the interface.

## Tokens

Every color comes from `src/styles/global.css`, under the variable names the shadcn components use. Never hard-code a Tailwind palette color (`text-amber-500`, `bg-zinc-900`).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--background` | `#fdfdfd` | `#080606` | Page |
| `--heading` | `#151515` | `#f2eff0` | Titles, names, anything chosen |
| `--foreground` | `#404040` | `#aca8a9` | Body text |
| `--card` | `#ffffff` | `#141112` | Cards and rows |
| `--primary` → `--primary-accent` | `#ea2845` → `#ea2868` | `#f23551` → `#e23770` | Gradient of the main button and of marks |
| `--brand` | `#d71e38` | `#f45f75` | Red text, with contrast in both themes |
| `--active` | red at 10% | red at 10% | Background of what is selected in lists |
| `--code` | `#1d1d1d` | `#151112` | Terminal and editor, dark in both themes |

States use `text-warning`, `text-success`, `text-destructive` and `text-info`. Borders are `border` (hairline) and `border-border-strong` (hover, keys, inputs).

## Utilities

- `panel`: floating surfaces (header, sidebar), opaque with the panel glow. No `backdrop-filter` anywhere, panels or overlays: the browser blurs again on every frame of a scroll or an animation, which halved the frame rate on a slow CPU.
- `bg-primary-gradient shadow-btn`: the main button and the icon tile of dialogs. One main button per area.
- `--glow`: the radial red glow of the page, already applied to the body.

## Type

- Manrope for the interface, Inconsolata only for code: package names, versions, commands, file paths, and the `@` of `components/brand.tsx`. Both are served from `public/fonts`.
- Sentence case everywhere. Uppercase only for the group labels of the sidebar and the rail (`PROJETO`, `MÓDULOS`, `SEU PROJETO`), as in the NestJS docs.

## Layout

A docs layout in four parts:

- **Header** (`header.tsx`): floating panel with the brand, search, API status, theme, language and `Gerar projeto`.
- **Sidebar** (`generator-nav.tsx`): sections of the page; the current one follows the scroll (`[data-nav-section]`), and a clicked link stays selected until the reader scrolls. The keyboard shortcuts sit at its bottom, above Recent / Load / Reset.
- **Content**: the project first, then the modules, each category a `<section data-nav-section>`, and a closing block (`project-finish.tsx`) with what will be generated, the two ways out (view files, generate) and the credits.
- **Rail** (`project-summary.tsx`): the project name and its base (NestJS, Node.js, platform, format, package manager), the summary of the choices, the terminal with the commands to run, and the secondary actions. Only the module list scrolls (fading at the bottom when long); the rest stays in view.
- **Widths:** up to 2200 px. Sidebar and rail are as tall as their content, capped at the viewport, so they never show an empty panel; from 1800 px they widen (18 rem and 22 rem) and module cards go to three columns when the content is wide enough (`@7xl`).

No area is left empty: an empty state says what to do and offers the first step (the rail suggests starter modules while there is none).

## Motion

Motion answers what the reader does and shows what changed; nothing moves on its own except the caret of the terminal. Everything is CSS (`tw-animate-css` and the tokens in `global.css`), and `prefers-reduced-motion` turns it all off.

| Token | Use |
| --- | --- |
| `ease-out-quint` | Default curve: fast start, long settle |
| `ease-spring` | Only for a choice the reader just made (switch thumb, `animate-pop`) |
| `enter-<n>` | The entrance of the page, once: header 0, sidebar 1, title 2, lead and rail 3, the form 4 (50 ms apart, 500 ms each) |
| `animate-pop` | Icon tile of a card the reader turned on (`useJustSelected`, never on load), copy confirmed |
| `animate-swap` | Text that changes in place: counts (`key={count}`), commands, a new file in the editor |
| `starting:` | Rows and chips that join a list (`starting:opacity-0 starting:-translate-x-2`) |

- One highlight slides to the current item instead of each item lighting up: the sidebar (`useIndicator`) and the terminal tabs. Measure the element from the value it stands for (`a[href="#${current}"]`), so the effect really depends on it; Biome's autofix removes dependencies the body does not read.
- Folders open by animating `grid-template-rows` from `0fr` to `1fr`; children mount on the first opening and stay, so closing slides too.
- Dialogs zoom from 0.96 and rise a little in 250 ms, and close in 150 ms; the overlay fades in 200 ms.
- Durations: 200 ms for colors, presses and the borders of cards, 300 ms for rows, 400–500 ms only for things that travel across the page (indicators, folders). Anything the reader waits for before acting, such as a dialog, stays under 300 ms.
- Buttons sink to `scale-[0.97]` while pressed; the main button grows its red shadow on hover.

## Details

- The hero has a dotted grid (`bg-dots`) fading away from the title.
- A chosen card gets a red line of light on its top edge, besides the border and shadow.
- Section titles show a `#` anchor on hover and link to themselves, as in the NestJS docs; the count of chosen cards turns red when there is any.

## Patterns

### Anything chosen

Module cards, option choices and added packages look the same:

- chosen: `border-primary/60 bg-card` with `shadow-[0_10px_30px_-18px_var(--primary)]`;
- not chosen: `bg-card/70`, `hover:border-border-strong`;
- unavailable: dashed border, transparent background, title in `text-muted-foreground`, and the reason written under it (`disabledReasons` on cards). Never lower the opacity of the whole card.

The icon sits in a bordered tile (`bg-background/70 rounded-[10px] border`, `border-primary/30` when chosen). Native checkboxes and radios stay in the DOM as `sr-only`, with a drawn mark beside them (gradient square for many choices, gradient dot for one) and the focus ring on the card (`has-focus-visible:ring-[3px]`).

Summary chips (choices of a card, stack of a recent project, `Prod`/`Dev`) are `bg-accent text-heading rounded-md px-1.5 py-0.5 text-xs font-semibold`.

### Dialogs

Dialogs of their own (preview, extra packages, recents, module options) open with a header row: the icon in a `bg-primary-gradient shadow-btn` tile, title and description, and `DialogCloseButton` (`DialogContent showClose={false}`), a bordered 36 px key with `Fechar (Esc)` as its title; every dialog closes with it, never with a bare icon. The search palette shows an `Esc` key at the end of its input instead. Lists scroll inside the dialog, and footers hold the counts and destructive actions. Searches look like the Ctrl K palette: an icon and a borderless input across the dialog.

A dialog a card owns is mounted on its first opening, not with the card: dozens of closed dialogs would render again on every change of the form.

While something loads, the dialog opens at once and shows a skeleton (`animate-pulse` bars) instead of waiting for the answer.

### Notices

Toasts (`ui/sonner.tsx`) have a short title and the reason as description: `toast.info(title, { description })`. They stay 8 seconds, stack expanded at the bottom right and can be closed.

### Shortcuts

Shortcuts are registered with `hooks/use-shortcut.ts` and printed with `ui/kbd.tsx`, which names the keys per system (`⌘ ⇧ ↵` on Apple, `Ctrl Shift Enter` elsewhere). Where there is no room, `compact` joins them in one key (`Ctrl ⇧ ↵`).

| Keys | Action |
| --- | --- |
| Ctrl K | Search modules (`module-search.tsx`) |
| Ctrl Enter | Generate the project |
| Ctrl Shift Enter | View the files |

### Icons

- Interface: `lucide-react`.
- Modules and choices: `public/icons/<folder>/<name>.svg`, through `ui/icon.tsx`. Logos that disappear on a dark background get a `<name>.dark.svg` beside them, listed in `DARK_VARIANTS`.
- Brand logos in the interface (GitHub, npm): Simple Icons through `react-icons/si`.
- Files and folders of the preview: the icons of Material Icon Theme with its NestJS icon pack, as in VS Code (`file-icon.tsx`). Only the icons generated projects use are copied, to `public/icons/files` and `public/icons/folders` (folders with their `-open` pair). `src/constants/file-icons.ts` matches a file by its whole name, then by its longest known extension (`users.controller.ts` → `controller.ts` → `ts`), and lists the icons with a drawing for light backgrounds (`LIGHT_VARIANTS`). `src/constants/folder-icons.ts` maps folder names: `FOLDER_ICONS` from the theme's own `folderNames`, `FOLDER_ALIASES` for folders the theme does not name (`logger`, `typeorm`, `entities`…), pointed at its closest icon. Anything else gets the plain file or folder.
- When the generator writes a new kind of file or folder, look its name up in the theme's `dist/material-icons.json` (Nest files in the `nest` pack of `dist/module/index.cjs`) and copy the SVG it points to; use an alias only when the theme has no entry.

### Code

The preview highlights with Shiki and the `initializr` theme of `lib/highlight.ts`; tokens are rendered as `<span style>`, because `dangerouslySetInnerHTML` is blocked.

## Credits

- **[Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme)** 5.41.0, by Material Extensions, MIT license: file and folder icons of the preview (`public/icons/files`, `public/icons/folders`; license beside them in `LICENSE`).
- **[Lucide](https://lucide.dev)**, ISC license: interface icons.
- **[Simple Icons](https://simpleicons.org)**, CC0, through `react-icons`: brand logos of the interface.
- **[Manrope](https://github.com/sharanda/manrope)** and **[Inconsolata](https://github.com/googlefonts/Inconsolata)**, SIL Open Font License: interface and code fonts (`public/fonts`).
- **[Shiki](https://shiki.style)**, MIT license: syntax highlighting of the preview.
