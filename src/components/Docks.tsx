import { onCleanup } from "@n3rdw1z4rd/smoke-ui";
import { DockLayout } from "../docks/layout";
import {
    axisOf, CENTER_MIN, dropPreview, dropTargetAt, MIN_SIZE, solve, TITLE_HEIGHT,
    type DockState, type DropTarget, type Edge, type Rect, type Solved,
} from "../docks/solve";
import { COLOR_ACCENT, COLOR_BG, COLOR_BG_ELEVATED, COLOR_BORDER, COLOR_FG, COLOR_FG_MUTED, FONT_MONO, FONT_SIZE_SM } from "../tokens";

/**
 * A dock: a titled panel for a DockHost. `id` names it in the host's DockLayout. Its title bar
 * moves it (drag it onto an edge of the screen or of another dock), and folds it (the button, or a
 * double-click).
 */
export const Dock = ({ id, title, children }: { id: string; title: string; children?: any }) => (
    <section className="smoke-dock" data-dock-id={id}>
        <header className="smoke-dock-title" title="Drag to move; double-click to fold">
            <span className="smoke-dock-name">{title}</span>
            <button className="smoke-dock-fold" type="button" aria-label={`Fold ${title}`} />
        </header>
        <div className="smoke-dock-body"><div className="smoke-dock-content">{children}</div></div>
    </section>
);

/**
 * Lays out its Docks (children) by `layout`: on the edges of the host and of each other, with
 * `center` (the app's main view) in what's left. Borders between docks resize them by dragging;
 * dragging one past its smallest folds it. Narrower than `stackBelow` px (a phone), the docks
 * stack under the center instead, and only fold.
 */
export const DockHost = ({ layout, center, children, stackBelow = 700 }: {
    layout: DockLayout; center: HTMLElement; children?: any; stackBelow?: number;
}) => {
    injectStyle();
    const docks = (Array.isArray(children) ? children.flat(Infinity) : [children])
        .filter((c: unknown): c is HTMLElement => c instanceof HTMLElement && !!c.dataset.dockId);
    const known = new Set(layout.state.get().map((d) => d.id));
    for (const d of docks) if (!known.has(d.dataset.dockId!)) throw new Error(`DockHost: no dock "${d.dataset.dockId}" in the layout`);

    const host = <div className="smoke-docks" /> as HTMLElement;
    const preview = <div className="smoke-dock-preview" /> as HTMLElement;
    center.classList.add("smoke-docks-center");
    host.append(center, ...docks);

    /** per dock: its element, border and handle */
    const parts = new Map(docks.map((element) => {
        const id = element.dataset.dockId!;
        const border = <div className="smoke-dock-border" data-dock-id={id} /> as HTMLElement;
        const handle = <div className="smoke-dock-handle" data-dock-id={id} title={`Open ${element.querySelector(".smoke-dock-name")?.textContent ?? id}`} /> as HTMLElement;
        host.append(border, handle);
        return [id, { element, border, handle }];
    }));
    host.append(preview);

    let solved: Solved = solve(layout.state.get(), { x: 0, y: 0, width: 1, height: 1 });
    let stacked = false;

    const place = (el: HTMLElement, r: Rect | null, display = "") => {
        el.style.display = r ? display : "none";
        if (!r) return;
        el.style.left = `${r.x}px`; el.style.top = `${r.y}px`;
        el.style.width = `${r.width}px`; el.style.height = `${r.height}px`;
    };

    const relayout = () => {
        const width = host.clientWidth, height = host.clientHeight;
        const state = layout.state.get();
        stacked = width > 0 && width < stackBelow;
        host.classList.toggle("smoke-docks-stacked", stacked);

        if (stacked) {
            // in order: the center, then each dock followed by the ones anchored to it
            const order: string[] = [];
            const visit = (anchor: string | null) => { for (const d of state) if (d.anchor === anchor) { order.push(d.id); visit(d.id); } };
            visit(null);
            center.style.cssText = "";
            for (const [id, p] of parts) {
                const d = state.find((s) => s.id === id)!;
                p.element.style.cssText = `order: ${order.indexOf(id) + 1}`;
                p.element.classList.toggle("smoke-dock-folded", d.collapsed);
                p.border.style.display = p.handle.style.display = "none";
                setFold(p.element, d, "title");
            }
            return;
        }
        if (!width || !height) return;

        solved = solve(state, { x: 0, y: 0, width, height }, naturalHeight);
        place(center, solved.center);
        for (const [id, p] of parts) {
            const s = solved.docks.get(id)!;
            const d = s.state;
            const toHandle = d.collapsed && axisOf(d.edge) === "x";
            p.element.style.order = "";
            place(p.element, s.hidden || toHandle ? null : s.rect);
            p.element.classList.toggle("smoke-dock-folded", d.collapsed);
            setFold(p.element, d, axisOf(d.edge) === "x" ? "handle" : "title");
            place(p.handle, s.handle ?? null);
            if (s.handle) p.handle.dataset.grow = s.grow;
            place(p.border, s.hidden || toHandle ? null : borderRect(s.rect, s.grow));
            p.border.dataset.axis = axisOf(s.grow);
        }
    };

    /** how tall a dock's content wants it: its content, its title and its border */
    const naturalHeight = (id: string) => {
        const content = parts.get(id)?.element.querySelector<HTMLElement>(".smoke-dock-content");
        return content ? content.offsetHeight + TITLE_HEIGHT + 1 : undefined;
    };

    const unsubscribe = layout.state.subscribe(() => relayout());
    // (the host resizing, or a dock's content growing or shrinking)
    const observer = new ResizeObserver(() => relayout());
    observer.observe(host);
    for (const p of parts.values()) {
        const content = p.element.querySelector(".smoke-dock-content");
        if (content) observer.observe(content);
    }
    onCleanup(host, () => { unsubscribe(); observer.disconnect(); });

    // folding: the title's button, or a double-click on the title
    // (stacked, on a phone: a tap on the title)
    host.addEventListener("click", (e) => {
        const target = e.target as HTMLElement;
        const button = target.closest(".smoke-dock-fold") ?? (stacked ? target.closest(".smoke-dock-title") : null);
        const id = button?.closest<HTMLElement>(".smoke-dock")?.dataset.dockId;
        if (id) layout.toggle(id);
    });
    host.addEventListener("dblclick", (e) => {
        const title = (e.target as HTMLElement).closest(".smoke-dock-title");
        const id = title?.closest<HTMLElement>(".smoke-dock")?.dataset.dockId;
        if (id && !stacked && !(e.target as HTMLElement).closest(".smoke-dock-fold")) layout.toggle(id);
    });

    // resizing: a border, or a folded dock's handle (a click opens it)
    host.addEventListener("pointerdown", (e) => {
        const target = e.target as HTMLElement;
        const grip = target.closest<HTMLElement>(".smoke-dock-border, .smoke-dock-handle");
        if (grip && !stacked && e.button === 0) { resize(e, grip.dataset.dockId!, grip.classList.contains("smoke-dock-handle")); return; }
        const title = target.closest<HTMLElement>(".smoke-dock-title");
        if (title && !stacked && e.button === 0 && !target.closest(".smoke-dock-fold")) move(e, title.closest<HTMLElement>(".smoke-dock")!.dataset.dockId!);
    });

    const resize = (e: PointerEvent, id: string, fromHandle: boolean) => {
        e.preventDefault();
        const s = solved.docks.get(id)!;
        const d = s.state;
        const axis = axisOf(d.edge);
        const grow = s.grow;
        // what it is now across its edge (folded: nothing, or its title)
        // (as it's shown: a dock with less content than its size is only as tall as that)
        const base = d.collapsed ? (axis === "x" ? 0 : TITLE_HEIGHT) : axis === "x" ? s.rect.width : s.rect.height;
        const limit = (axis === "x" ? solved.host.width : solved.host.height) - CENTER_MIN;
        const sign = grow === "left" || grow === "top" ? -1 : 1;
        const start = axis === "x" ? e.clientX : e.clientY;
        let moved = 0;
        const el = e.target as HTMLElement;
        el.setPointerCapture(e.pointerId);
        host.classList.add(axis === "x" ? "smoke-docks-resizing-x" : "smoke-docks-resizing-y");

        const onMove = (m: PointerEvent) => {
            const delta = ((axis === "x" ? m.clientX : m.clientY) - start) * sign;
            moved = Math.max(moved, Math.abs(delta));
            const size = base + delta;
            // (folded, it keeps the size it had, to open as it was)
            if (size < MIN_SIZE / 2) layout.update(id, { collapsed: true, size: d.size });
            else layout.update(id, { collapsed: false, size: Math.round(Math.min(limit, Math.max(MIN_SIZE, size))) });
        };
        const onUp = () => {
            el.removeEventListener("pointermove", onMove);
            el.removeEventListener("pointerup", onUp);
            el.removeEventListener("pointercancel", onUp);
            host.classList.remove("smoke-docks-resizing-x", "smoke-docks-resizing-y");
            // (a click on a handle opens the dock as it was)
            if (fromHandle && moved < 4) layout.update(id, { collapsed: false });
        };
        el.addEventListener("pointermove", onMove);
        el.addEventListener("pointerup", onUp);
        el.addEventListener("pointercancel", onUp);
    };

    // moving: drag a title onto an edge of the screen or of another dock (Escape cancels)
    const move = (e: PointerEvent, id: string) => {
        const el = e.target as HTMLElement;
        const sx = e.clientX, sy = e.clientY;
        let dragging = false;
        let target: DropTarget | null = null;
        const dock = parts.get(id)!.element;
        el.setPointerCapture(e.pointerId);

        const at = (m: PointerEvent) => {
            const r = host.getBoundingClientRect();
            return [m.clientX - r.left, m.clientY - r.top];
        };
        const onMove = (m: PointerEvent) => {
            if (!dragging && Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return;
            dragging = true;
            dock.classList.add("smoke-dock-moving");
            const [x, y] = at(m);
            target = dropTargetAt(layout.state.get(), solved, id, x, y);
            const size = solved.docks.get(id)?.state.size ?? 240;
            place(preview, target && dropPreview(solved, target, size), "block");
        };
        const end = (drop: boolean) => {
            el.removeEventListener("pointermove", onMove);
            el.removeEventListener("pointerup", onUp);
            el.removeEventListener("pointercancel", onCancel);
            window.removeEventListener("keydown", onKey, true);
            dock.classList.remove("smoke-dock-moving");
            place(preview, null);
            if (drop && dragging && target) layout.move(id, target, solved);
        };
        const onUp = () => end(true);
        const onCancel = () => end(false);
        const onKey = (k: KeyboardEvent) => {
            if (k.key !== "Escape") return;
            k.preventDefault();
            k.stopPropagation();
            end(false);
        };
        el.addEventListener("pointermove", onMove);
        el.addEventListener("pointerup", onUp);
        el.addEventListener("pointercancel", onCancel);
        window.addEventListener("keydown", onKey, true);
    };

    queueMicrotask(relayout);
    return host;
};

/** the fold button's arrow: toward where it folds (a handle on its edge, or up to its title) */
function setFold(dock: HTMLElement, d: DockState, to: "handle" | "title") {
    const button = dock.querySelector<HTMLElement>(".smoke-dock-fold");
    if (!button) return;
    const arrows: Record<Edge, string> = { left: "‹", right: "›", top: "▴", bottom: "▾" };
    button.textContent = to === "handle" ? arrows[d.edge] : d.collapsed ? "▸" : "▾";
}

/** the grab strip on a dock's growing side */
function borderRect(r: Rect, grow: Edge): Rect {
    const t = 6;
    switch (grow) {
        case "left": return { x: r.x - t / 2, y: r.y, width: t, height: r.height };
        case "right": return { x: r.x + r.width - t / 2, y: r.y, width: t, height: r.height };
        case "top": return { x: r.x, y: r.y - t / 2, width: r.width, height: t };
        case "bottom": return { x: r.x, y: r.y + r.height - t / 2, width: r.width, height: t };
    }
}

let styled = false;
function injectStyle() {
    if (styled || typeof document === "undefined") return;
    styled = true;
    const style = document.createElement("style");
    style.id = "smoke-docks-style";
    style.textContent = `
.smoke-docks { position: relative; overflow: hidden; min-width: 0; min-height: 0; }
.smoke-docks > .smoke-docks-center, .smoke-docks > .smoke-dock { position: absolute; box-sizing: border-box; }
.smoke-dock { display: flex; flex-direction: column; background: ${COLOR_BG}; color: ${COLOR_FG}; font-family: ${FONT_MONO};
  border: 1px solid ${COLOR_BORDER}; margin: 0; overflow: hidden; }
.smoke-dock-title { flex: none; height: ${TITLE_HEIGHT - 1}px; display: flex; align-items: center; gap: 6px; padding: 0 4px 0 10px;
  background: ${COLOR_BG_ELEVATED}; color: ${COLOR_FG_MUTED}; font-size: ${FONT_SIZE_SM}; cursor: grab; user-select: none; }
.smoke-dock-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: .03em; }
.smoke-dock-fold { flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: none;
  color: inherit; font: inherit; line-height: 1; cursor: pointer; }
.smoke-dock-fold:hover { background: ${COLOR_BG}; color: ${COLOR_FG}; }
.smoke-dock-body { flex: 1; min-height: 0; overflow: auto; }
.smoke-dock-folded .smoke-dock-body { display: none; }
.smoke-dock-moving { opacity: .5; }
.smoke-dock-border { position: absolute; z-index: 5; touch-action: none; }
.smoke-dock-border[data-axis="x"] { cursor: col-resize; }
.smoke-dock-border[data-axis="y"] { cursor: row-resize; }
.smoke-dock-border:hover, .smoke-docks-resizing-x .smoke-dock-border:active, .smoke-docks-resizing-y .smoke-dock-border:active {
  background: ${COLOR_ACCENT}; opacity: .6; }
.smoke-docks-resizing-x { cursor: col-resize; user-select: none; }
.smoke-docks-resizing-y { cursor: row-resize; user-select: none; }
.smoke-dock-handle { position: absolute; z-index: 6; box-sizing: border-box; background: ${COLOR_BG_ELEVATED};
  border: 1px solid ${COLOR_BORDER}; cursor: col-resize; touch-action: none; }
.smoke-dock-handle[data-grow="left"] { border-radius: 6px 0 0 6px; border-right: 0; }
.smoke-dock-handle[data-grow="right"] { border-radius: 0 6px 6px 0; border-left: 0; }
.smoke-dock-handle::after { content: ""; position: absolute; left: 50%; top: 50%; width: 2px; height: 22px;
  transform: translate(-50%, -50%); border-left: 2px dotted ${COLOR_FG_MUTED}; }
.smoke-dock-handle:hover { background: ${COLOR_ACCENT}; }
.smoke-dock-preview { position: absolute; z-index: 8; box-sizing: border-box; pointer-events: none;
  background: color-mix(in srgb, ${COLOR_ACCENT} 25%, transparent); border: 2px solid ${COLOR_ACCENT}; display: none; }
.smoke-docks-stacked { display: flex; flex-direction: column; overflow: auto; }
.smoke-docks-stacked > .smoke-docks-center { position: relative; flex: none; height: var(--smoke-docks-center-height, 55vh); }
.smoke-docks-stacked > .smoke-dock { position: relative; flex: none; }
.smoke-docks-stacked .smoke-dock-title { cursor: pointer; }
`;
    document.head.append(style);
}
