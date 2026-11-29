/**
 * Dock layout, as plain data and functions (no DOM): where each dock goes, given where it's
 * anchored and how big it is.
 *
 * A dock is anchored to an edge of the host (the screen) or to an edge of another dock:
 * - on a host edge, it's a strip along that edge (the first one in the list nearest the edge);
 * - on another dock's edge, it takes a slice of that dock's space on that side: under a dock (its
 *   bottom edge), it's as wide as that dock; beside it, as tall. Whatever a dock is anchored to
 *   moves it along when it changes.
 *
 * Each dock has one size, across its edge (a width on left and right edges, a height on top and
 * bottom); the other way, it fills what it's given. What's left in the middle is the center
 * (the app's main view).
 */

export type Edge = 'left' | 'right' | 'top' | 'bottom';

/** a dock's place in the layout (what's saved) */
export interface DockState {
    id: string,
    /** the dock it's anchored to; null: an edge of the host */
    anchor: string | null,
    edge: Edge,
    /** px across its edge */
    size: number,
    /**
     * Folded away: one on a left or right edge folds to a small handle on that edge (and the docks
     * stacked in its column with it); one on a top or bottom edge, to its title bar.
     */
    collapsed: boolean,
}

export interface Rect { x: number, y: number, width: number, height: number }

export interface PlacedDock {
    state: DockState,
    /** where the dock itself is (without the docks anchored to it) */
    rect: Rect,
    /** where it is with the docks anchored to it */
    slice: Rect,
    /** the side it grows from when it's made bigger: where its resize border is */
    grow: Edge,
    /** squeezed to nothing (in a collapsed column): not shown at all */
    hidden: boolean,
    /** collapsed to a handle: where the handle is */
    handle?: Rect,
}

export interface Solved {
    host: Rect,
    center: Rect,
    docks: Map<string, PlacedDock>,
}

/** title bar height, px */
export const TITLE_HEIGHT = 26;
/** the smallest a dock gets across its edge, px (smaller collapses it) */
export const MIN_SIZE = 80;
/** the least the center keeps, px each way */
export const CENTER_MIN = 120;
/** a collapsed handle, px */
export const HANDLE = { across: 14, along: 56 };

export const axisOf = (edge: Edge): 'x' | 'y' => (edge === 'left' || edge === 'right' ? 'x' : 'y');
export const opposite = (edge: Edge): Edge => ({ left: 'right', right: 'left', top: 'bottom', bottom: 'top' } as const)[edge];
const extent = (r: Rect, axis: 'x' | 'y') => (axis === 'x' ? r.width : r.height);

export function childrenOf(docks: DockState[], id: string | null): DockState[] {
    return docks.filter((d) => d.anchor === id);
}

/**
 * How tall each dock's content wants it (with its title), px; undefined: as tall as it's given.
 * A dock is never taller than that.
 */
export type NaturalHeight = (id: string) => number | undefined;

/** how much a dock takes along `axis` itself: its size across its edge (collapsed: 0, or its title; never taller than its content), else nothing */
function own(d: DockState, axis: 'x' | 'y', natural: NaturalHeight): number {
    if (axisOf(d.edge) !== axis) return 0;
    if (d.collapsed) return axis === 'x' ? 0 : TITLE_HEIGHT;
    return axis === 'y' ? Math.min(d.size, Math.max(TITLE_HEIGHT, natural(d.id) ?? Infinity)) : d.size;
}

/** how much a dock takes along `axis` with the docks anchored to it */
function need(docks: DockState[], d: DockState, axis: 'x' | 'y', natural: NaturalHeight): number {
    let n = own(d, axis, natural);
    for (const c of childrenOf(docks, d.id)) {
        // (docks along this axis add up; ones the other way sit beside it, sharing it)
        n = axisOf(c.edge) === axis ? n + need(docks, c, axis, natural) : Math.max(n, need(docks, c, axis, natural));
    }
    return n;
}

/** cuts a slice `t` thick off `rect`'s `edge` side (rect keeps the rest) */
function carve(rect: Rect, edge: Edge, t: number): Rect {
    switch (edge) {
        case 'left': { const s = { ...rect, width: t }; rect.x += t; rect.width -= t; return s; }
        case 'right': { rect.width -= t; return { ...rect, x: rect.x + rect.width, width: t }; }
        case 'top': { const s = { ...rect, height: t }; rect.y += t; rect.height -= t; return s; }
        case 'bottom': { rect.height -= t; return { ...rect, y: rect.y + rect.height, height: t }; }
    }
}

/**
 * Lays the docks out in `host`. `natural` says how tall each dock's content wants it: no dock is
 * taller, and the docks stacked over and under one pack against it, the room left over going to
 * the bottom.
 */
export function solve(docks: DockState[], host: Rect, natural: NaturalHeight = () => undefined): Solved {
    const placed = new Map<string, PlacedDock>();
    const free = { ...host };
    const needOf = (d: DockState, axis: 'x' | 'y') => need(docks, d, axis, natural);

    const place = (d: DockState, slice: Rect, grow: Edge, folded: boolean) => {
        const rest = { ...slice };
        const kids = childrenOf(docks, d.id);
        const fold = folded || d.collapsed;

        // beside it (left and right): strips as tall as it all, the last anchored the outermost
        for (const c of kids.filter((k) => axisOf(k.edge) === 'x').reverse()) {
            // the dock keeps at least its own width if it has one, else room for its title
            const keep = axisOf(d.edge) === 'x' ? own(d, 'x', natural) : TITLE_HEIGHT;
            const t = Math.max(0, Math.min(needOf(c, 'x'), rest.width - keep));
            // a dock grows into what it's anchored to if that fills its way; else as that one grows
            place(c, carve(rest, c.edge, t), axisOf(d.edge) !== 'x' ? opposite(c.edge) : grow, fold);
        }

        // over and under it: stacked against it; short of room, the innermost give way first
        const ys = kids.filter((k) => axisOf(k.edge) === 'y');
        const heights = new Map<string, number>();
        let room = rest.height - (axisOf(d.edge) === 'y' ? own(d, 'y', natural) : TITLE_HEIGHT);
        for (const c of [...ys].reverse()) {
            const t = Math.max(0, Math.min(needOf(c, 'y'), room));
            heights.set(c.id, t);
            room -= t;
        }
        const stacked = [...heights.values()].reduce((a, b) => a + b, 0);
        // its own height: fixed, or (filling) what's left, but no taller than its content
        let height = rest.height - stacked;
        if (axisOf(d.edge) !== 'y') height = Math.min(height, Math.max(TITLE_HEIGHT, natural(d.id) ?? Infinity));
        const gap = rest.height - stacked - height >= 1;
        // with room left over (at the bottom), each grows downward, pushing the ones below into it
        const growY = (c: DockState): Edge => (axisOf(d.edge) === 'y' ? grow : gap ? 'bottom' : opposite(c.edge));

        // top to bottom: the ones over it (outermost first), it, the ones under it (innermost first)
        let y = rest.y;
        for (const c of ys.filter((k) => k.edge === 'top').reverse()) {
            const h = heights.get(c.id)!;
            place(c, { x: rest.x, y, width: rest.width, height: h }, growY(c), fold);
            y += h;
        }
        const rect = { x: rest.x, y, width: rest.width, height };
        y += height;
        for (const c of ys.filter((k) => k.edge === 'bottom')) {
            const h = heights.get(c.id)!;
            place(c, { x: rest.x, y, width: rest.width, height: h }, growY(c), fold);
            y += h;
        }

        const hidden = rect.width < 1 || rect.height < 1;
        const p: PlacedDock = { state: d, rect, slice, grow, hidden };
        if (d.collapsed && axisOf(d.edge) === 'x' && !folded && slice.height >= HANDLE.along) {
            // (on the line it folded to, midway along its column, sticking out the way it grows)
            const x = grow === 'left' ? rect.x - HANDLE.across : rect.x + rect.width;
            p.handle = { x, y: slice.y + (slice.height - HANDLE.along) / 2, width: HANDLE.across, height: HANDLE.along };
        }
        placed.set(d.id, p);
    };

    for (const r of childrenOf(docks, null)) {
        const axis = axisOf(r.edge);
        const t = Math.max(0, Math.min(needOf(r, axis), extent(free, axis) - CENTER_MIN));
        place(r, carve(free, r.edge, t), opposite(r.edge), false);
    }

    return { host, center: free, docks: placed };
}

/** `id` and every dock anchored to it, through any number of docks */
export function subtreeOf(docks: DockState[], id: string): Set<string> {
    const out = new Set([id]);
    for (let grew = true; grew;) {
        grew = false;
        for (const d of docks) if (d.anchor && out.has(d.anchor) && !out.has(d.id)) { out.add(d.id); grew = true; }
    }
    return out;
}

/** whether two rects share a stretch of border */
function touching(a: Rect, b: Rect): boolean {
    const e = 0.5;
    const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > e;
    const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > e;
    const meetX = Math.abs(a.x + a.width - b.x) < e || Math.abs(b.x + b.width - a.x) < e;
    const meetY = Math.abs(a.y + a.height - b.y) < e || Math.abs(b.y + b.height - a.y) < e;
    return (meetX && overlapY) || (meetY && overlapX);
}

/** whether a rect lies against the host's border */
function onHostEdge(r: Rect, host: Rect): boolean {
    const e = 0.5;
    return Math.abs(r.x - host.x) < e || Math.abs(r.y - host.y) < e
        || Math.abs(r.x + r.width - host.x - host.width) < e || Math.abs(r.y + r.height - host.y - host.height) < e;
}

/**
 * The docks that move along with `id`: those anchored to it that are held by nothing else (not
 * against the host's border, nor against another dock), with everything anchored to them.
 */
export function travellers(docks: DockState[], solved: Solved, id: string): Set<string> {
    const moving = subtreeOf(docks, id);
    const out = new Set([id]);
    for (const c of childrenOf(docks, id)) {
        const p = solved.docks.get(c.id);
        if (!p) continue;
        const held = onHostEdge(p.slice, solved.host) || [...solved.docks.values()].some((o) =>
            !moving.has(o.state.id) && !o.hidden && touching(p.slice, o.rect));
        if (!held) for (const t of subtreeOf(docks, c.id)) out.add(t);
    }
    return out;
}

/** where a dock is dropped: an edge of the host (anchor null) or of another dock */
export interface DropTarget { anchor: string | null, edge: Edge }

/**
 * Moves dock `id` to `target`. The docks moving along with it come too (see `travellers`); the
 * others anchored to it stay where they are: the first takes its place, the rest anchor to that.
 * On a host edge, it goes nearest the edge. Its size carries over, or, if its edge turns the
 * other way, it takes the size it had that way.
 */
export function moveDock(docks: DockState[], solved: Solved, id: string, target: DropTarget): DockState[] {
    const dock = docks.find((d) => d.id === id);
    if (!dock || (target.anchor !== null && subtreeOf(docks, id).has(target.anchor))) return docks;

    const coming = travellers(docks, solved, id);
    const out = docks.map((d) => ({ ...d }));
    const self = out.find((d) => d.id === id)!;
    const index = out.indexOf(self);

    // the ones staying behind
    const staying = out.filter((d) => d.anchor === id && !coming.has(d.id));
    if (staying.length) {
        const [first, ...rest] = staying;
        first.anchor = self.anchor;
        first.edge = self.edge;
        if (axisOf(first.edge) !== axisOf(staying[0].edge)) first.size = sizeAlong(solved, first.id, axisOf(first.edge));
        for (const r of rest) r.anchor = first.id;
        // (it takes the moved dock's place in the order)
        out.splice(out.indexOf(first), 1);
        out.splice(index, 0, first);
    }

    out.splice(out.indexOf(self), 1);
    if (axisOf(target.edge) !== axisOf(self.edge)) self.size = sizeAlong(solved, id, axisOf(target.edge));
    self.anchor = target.anchor;
    self.edge = target.edge;

    if (target.anchor === null) {
        // nearest the host's edge: before the others on it
        const first = out.findIndex((d) => d.anchor === null && d.edge === target.edge);
        out.splice(first < 0 ? out.length : first, 0, self);
    } else {
        // outermost on that side of the dock
        out.push(self);
    }
    return out;
}

/** a dock's size the other way, as it's shown now (for turning it) */
function sizeAlong(solved: Solved, id: string, axis: 'x' | 'y'): number {
    const p = solved.docks.get(id);
    const n = p ? Math.round(extent(p.rect, axis)) : 0;
    return n >= MIN_SIZE ? Math.min(n, 400) : 240;
}

/** how near a host edge (px) a drop goes onto it */
export const HOST_EDGE_REACH = 40;

/**
 * Where dropping dock `id` at (x, y) would put it: onto the host edge it's near, else onto the
 * nearest edge of the dock under it (not itself or one anchored to it); null over the center.
 */
export function dropTargetAt(docks: DockState[], solved: Solved, id: string, x: number, y: number): DropTarget | null {
    const h = solved.host;
    const toHost: [Edge, number][] = [['left', x - h.x], ['right', h.x + h.width - x], ['top', y - h.y], ['bottom', h.y + h.height - y]];
    const [hostEdge, hostDistance] = toHost.reduce((a, b) => (b[1] < a[1] ? b : a));
    if (hostDistance >= 0 && hostDistance < HOST_EDGE_REACH) return { anchor: null, edge: hostEdge };

    const excluded = subtreeOf(docks, id);
    for (const p of solved.docks.values()) {
        const r = p.rect;
        if (excluded.has(p.state.id) || p.hidden || x < r.x || y < r.y || x > r.x + r.width || y > r.y + r.height) continue;
        // the nearest side, measured as a share of the dock's size (so a tall dock's sides still win near them)
        const sides: [Edge, number][] = [
            ['left', (x - r.x) / r.width], ['right', (r.x + r.width - x) / r.width],
            ['top', (y - r.y) / r.height], ['bottom', (r.y + r.height - y) / r.height],
        ];
        return { anchor: p.state.id, edge: sides.reduce((a, b) => (b[1] < a[1] ? b : a))[0] };
    }
    return null;
}

/** the band a drop onto `target` would roughly take (for showing it while dragging) */
export function dropPreview(solved: Solved, target: DropTarget, size: number): Rect | null {
    const r = target.anchor === null ? solved.host : solved.docks.get(target.anchor)?.rect;
    if (!r) return null;
    const axis = axisOf(target.edge);
    const t = Math.min(size, extent(r, axis) / 2);
    const rect = { ...r };
    if (target.anchor === null) return carve(rect, target.edge, t);
    return carve(rect, target.edge, t);
}

/**
 * Checks a saved layout against the docks there are: every id once, edges real, anchors to docks
 * there are, no loops. Returns the layout, cleaned, or null if it won't do.
 */
export function validate(saved: unknown, ids: string[]): DockState[] | null {
    if (!Array.isArray(saved) || saved.length !== ids.length) return null;
    const edges = new Set(['left', 'right', 'top', 'bottom']);
    const seen = new Set<string>();
    const out: DockState[] = [];
    for (const d of saved) {
        if (!d || typeof d !== 'object') return null;
        const { id, anchor, edge, size, collapsed } = d as Record<string, unknown>;
        if (typeof id !== 'string' || !ids.includes(id) || seen.has(id)) return null;
        if (anchor !== null && (typeof anchor !== 'string' || !ids.includes(anchor) || anchor === id)) return null;
        if (typeof edge !== 'string' || !edges.has(edge) || typeof size !== 'number' || !Number.isFinite(size)) return null;
        seen.add(id);
        out.push({ id, anchor, edge: edge as Edge, size: Math.max(MIN_SIZE, Math.round(size)), collapsed: collapsed === true });
    }
    // every dock reaches the host by its anchors
    for (const d of out) {
        let at: DockState | undefined = d;
        for (let steps = 0; at && at.anchor !== null; steps++) {
            if (steps > out.length) return null;
            at = out.find((o) => o.id === at!.anchor);
        }
        if (!at) return null;
    }
    return out;
}
