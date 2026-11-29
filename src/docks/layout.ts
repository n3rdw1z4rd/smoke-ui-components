import { Signal } from "@n3rdw1z4rd/smoke-ui";
import { axisOf, MIN_SIZE, moveDock, validate, type DockState, type DropTarget, type Edge, type Solved } from "./solve";

/** a dock as an app first lays it out (`size` defaults to 240, `anchor` to a host edge) */
export interface DockSpec {
    id: string,
    edge: Edge,
    anchor?: string | null,
    size?: number,
    collapsed?: boolean,
}

/**
 * Where an app's docks are: their anchors, sizes and which are collapsed (a signal: `state`),
 * kept in this browser under `storageKey` (null: not kept). A kept layout that doesn't fit the
 * docks there are (one added or taken away since) gives way to the defaults.
 */
export class DockLayout {
    readonly state: Signal<DockState[]>;
    private readonly defaults: DockState[];
    private readonly storageKey: string | null;

    constructor(storageKey: string | null, defaults: DockSpec[]) {
        this.storageKey = storageKey;
        this.defaults = defaults.map((d) => ({
            id: d.id, edge: d.edge, anchor: d.anchor ?? null, size: Math.max(MIN_SIZE, d.size ?? 240), collapsed: d.collapsed ?? false,
        }));
        const ids = this.defaults.map((d) => d.id);
        if (!validate(this.defaults, ids)) throw new Error("DockLayout: the default layout doesn't hold together (unknown anchors, or a loop)");
        this.state = new Signal(this.load(ids) ?? this.defaults);
        this.state.subscribe((s) => this.save(s));
    }

    /** the dock `id`'s state */
    get(id: string): DockState | undefined {
        return this.state.get().find((d) => d.id === id);
    }

    /** Changes dock `id`'s state. */
    update(id: string, change: Partial<Pick<DockState, "size" | "collapsed">>): void {
        this.state.set(this.state.get().map((d) => (d.id === id ? { ...d, ...change } : d)));
    }

    /** Collapses dock `id`, or opens it again. */
    toggle(id: string): void {
        const d = this.get(id);
        if (d) this.update(id, { collapsed: !d.collapsed });
    }

    /** Moves dock `id` to `target` (see moveDock); `solved` is the layout as it's shown now. */
    move(id: string, target: DropTarget, solved: Solved): void {
        this.state.set(moveDock(this.state.get(), solved, id, target));
    }

    /** Back to the app's own layout. */
    reset(): void {
        this.state.set(this.defaults.map((d) => ({ ...d })));
    }

    /** whether dock `id` folds to a handle when collapsed (on a left or right edge) or to its title */
    foldsToHandle(id: string): boolean {
        const d = this.get(id);
        return !!d && axisOf(d.edge) === "x";
    }

    private load(ids: string[]): DockState[] | null {
        if (!this.storageKey) return null;
        try {
            return validate(JSON.parse(localStorage.getItem(this.storageKey) ?? "null"), ids);
        } catch {
            return null;
        }
    }

    private save(state: DockState[]): void {
        if (!this.storageKey) return;
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(state));
        } catch { /* not kept */ }
    }
}
