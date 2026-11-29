# @n3rdw1z4rd/smoke-ui-components

A small set of convenience components — `Panel`, `Row`, `Slider`,
`Checkbox`, `Vec3Group`, and docks (`DockHost`, `Dock`) — for
[`@n3rdw1z4rd/smoke-ui`](https://www.npmjs.com/package/@n3rdw1z4rd/smoke-ui),
themeable via CSS custom properties.

## Install

```bash
npm install @n3rdw1z4rd/smoke-ui @n3rdw1z4rd/smoke-ui-components
```

`@n3rdw1z4rd/smoke-ui` is a peer dependency — your project needs its own
JSX setup (see that package's README) for these components to render.

## Usage

```tsx
import { Signal } from "@n3rdw1z4rd/smoke-ui";
import { Panel, Vec3Group } from "@n3rdw1z4rd/smoke-ui-components";

const posX = new Signal(0);
const posY = new Signal(0);
const posZ = new Signal(0);

const DebugPanel = () => (
  <Panel title="Box Transform">
    <Vec3Group title="Position" x={posX} y={posY} z={posZ} min={-5} max={5} step={0.1} />
  </Panel>
);

document.body.append(<DebugPanel />);
```

A default dark theme is applied automatically the moment this package is
imported — no setup required to get a reasonable-looking result immediately.

## Theming

Every visual property in these components — colors, spacing, radius, font —
is a named constant from `tokens.ts` whose *value* is a CSS `var()`
reference, not a hardcoded literal. That gets you two things at once:

- **Compile-time safety.** Import `COLOR_ACCENT` instead of writing
  `"var(--smoke-accent)"` by hand, and a typo or rename is a TypeScript
  error instead of a silently broken style.
- **Runtime theming with zero JavaScript re-render.** Since the underlying
  value is still a CSS variable, changing it repaints every component that
  references it immediately — no signal, no subscription, no re-render pass.

### Changing the theme

```ts
import { setTheme } from "@n3rdw1z4rd/smoke-ui-components";

setTheme({ accent: "#ff4477", bg: "#111111" });
```

`setTheme` only overrides the keys you pass — anything omitted keeps its
current value. Call it any time; every mounted component using that
variable updates instantly.

### Full theme shape

```ts
import { defaultTheme, setTheme } from "@n3rdw1z4rd/smoke-ui-components";

setTheme({
  ...defaultTheme,
  bg: "#ffffff",
  fg: "#111111",
  // ...override the rest as needed
});
```

### Scoped themes

`setTheme` accepts an optional second argument — the element to apply
variables to (defaults to `document.documentElement`, i.e. global). Pass a
specific container element to theme just one panel differently from the
rest of the page:

```ts
setTheme({ accent: "#22cc88" }, someContainerElement);
```

### Available tokens

| Category | Tokens |
|---|---|
| Color | `bg`, `bgElevated`, `fg`, `fgMuted`, `accent`, `border` |
| Spacing | `spacingXs`, `spacingSm`, `spacingMd`, `spacingLg` |
| Radius | `radiusSm`, `radiusMd` |
| Typography | `fontMono`, `fontSizeSm`, `fontSizeMd` |

## Components

- **`Panel({ title, children })`** — a titled container.
- **`Row({ label, children })`** — a label + control row, used inside `Panel`.
- **`Slider({ label, signal, min, max, step? })`** — a range input bound to
  a `Signal<number>`.
- **`Checkbox({ label, signal })`** — a checkbox bound to a `Signal<boolean>`.
- **`Vec3Group({ title, x, y, z, min, max, step? })`** — three `Slider`s for
  x/y/z, e.g. for position/rotation/scale.

## Docks

Panels anchored to the edges of the screen or of each other, around the
app's main view, resized, folded and moved by dragging, the layout kept in
the browser.

```tsx
import { Dock, DockHost, DockLayout } from "@n3rdw1z4rd/smoke-ui-components";

const layout = new DockLayout("my-app.layout", [
  { id: "palette", edge: "left", size: 220 },
  { id: "scene", edge: "right", size: 260 },
  { id: "model", anchor: "scene", edge: "bottom", size: 220 },
]);

document.body.append(
  <DockHost layout={layout} center={viewportElement}>
    <Dock id="palette" title="Palette">…</Dock>
    <Dock id="scene" title="Scene">…</Dock>
    <Dock id="model" title="Model">…</Dock>
  </DockHost>,
);
```

Give the host a size (e.g. `flex: 1` in a column, or a fixed height): the
docks and `center` are placed inside it.

- **Anchors.** A dock on a host edge is a strip along it (the first one
  listed nearest the edge). A dock on another dock's edge takes a slice of
  that dock's space: under it, as wide as it; beside it, as tall. Each dock
  has one `size`, across its edge; the other way it fills what it's given.
  Docks follow what they're anchored to as it's resized or moved.
- **Resizing.** Drag the border on the side a dock grows from (into the
  center, or into the dock it's stacked on).
- **Folding.** Drag a border past the dock's smallest size, click the
  title's button, or double-click the title. A dock on a left or right edge
  folds to a small handle midway along that edge (click it to open the dock
  as it was, or drag it out); one on a top or bottom edge folds to its title.
- **Moving.** Drag a dock by its title onto an edge of the screen or of
  another dock: a preview shows where it would go (Escape cancels). Docks
  anchored to it come along if it's all that holds them; ones that also lie
  against the screen's border or another dock stay, the first taking its
  place.
- **Kept** in `localStorage` under the key given (`null`: not kept);
  `layout.reset()` goes back to the defaults. A kept layout that no longer
  fits the app's docks gives way to the defaults.
- **Phones.** Narrower than `stackBelow` px (700 by default), the docks stack
  under the center (`--smoke-docks-center-height` tall, 55vh by default), and
  a tap on a title folds them.

The layout logic is plain functions (`solve`, `moveDock`, `dropTargetAt`) on
plain data (`DockState[]`), tested without a browser (`npm test`).
`npm run demo` serves a page to try them on.

## Using it before a release

`npm install github:n3rdw1z4rd/smoke-ui-components#<branch or commit>` works
too: `prepare` builds `dist/` after the clone.

## Sheets, tabs and dialogs

```tsx
import { Signal } from "@n3rdw1z4rd/smoke-ui";
import { Sheet, Tabs, confirmBox } from "@n3rdw1z4rd/smoke-ui-components";

const settingsOpen = new Signal(false);
document.body.append(
  <Sheet title="Settings" open={settingsOpen}>
    <Tabs pages={[
      { id: "view", label: "View", content: <div>…</div> },
      { id: "interface", label: "Interface", content: <div>…</div> },
    ]} />
  </Sheet>,
);
settingsOpen.set(true);

if (await confirmBox("Empty the trash?", "3 documents go for good.", "Empty", "Cancel", true)) { … }
```

- **`Sheet({ title, open, width? })`**: a titled window over the page, the
  rest shaded and out of reach (a modal `<dialog>`), open while `open` is
  true; the ×, Escape or a click on the shade closes it.
- **`Tabs({ pages, selected? })`**: a strip of tabs over pages, one showing:
  the one `selected` (a `Signal<string>`) names. Arrow keys, Home and End move
  along the strip.
- **`ask(title, text, buttons)`**, **`confirmBox(title, text, ok?, cancel?, danger?)`**,
  **`alertBox(title, text, ok?)`**: small dialogs in place of the browser's
  `confirm()` and `alert()`, resolving to the button pressed (Escape: the
  last, i.e. Cancel). One at a time; a second waits for the first.

`npm run demo` then `/sheets.html` shows them.

## License

MIT
