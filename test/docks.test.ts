import { describe, expect, it } from 'vitest';
import { dropTargetAt, moveDock, solve, travellers, validate, type DockState, type Solved } from '../src/docks/solve';

const host = { x: 0, y: 0, width: 1000, height: 600 };
const dock = (id: string, edge: DockState['edge'], size: number, anchor: string | null = null, collapsed = false): DockState => ({ id, anchor, edge, size, collapsed });

/** the voxel editor's: Palette on the left; Scene on the right, Model under it, View under that */
const editor = () => [
    dock('palette', 'left', 220), dock('scene', 'right', 260),
    dock('model', 'bottom', 220, 'scene'), dock('view', 'bottom', 150, 'model'),
];
const rect = (s: Solved, id: string) => s.docks.get(id)!.rect;

describe('solve', () => {
    it('puts strips on host edges and stacks docks under the ones they are anchored to', () => {
        const s = solve(editor(), host);
        expect(rect(s, 'palette')).toEqual({ x: 0, y: 0, width: 220, height: 600 });
        expect(rect(s, 'scene')).toEqual({ x: 740, y: 0, width: 260, height: 230 });
        expect(rect(s, 'model')).toEqual({ x: 740, y: 230, width: 260, height: 220 });
        expect(rect(s, 'view')).toEqual({ x: 740, y: 450, width: 260, height: 150 });
        expect(s.center).toEqual({ x: 220, y: 0, width: 520, height: 600 });
    });

    it('grows each dock from the side facing what gives way', () => {
        const s = solve([...editor(), dock('side', 'left', 100, 'scene')], host);
        const grow = Object.fromEntries([...s.docks].map(([id, p]) => [id, p.grow]));
        expect(grow).toEqual({ palette: 'right', scene: 'left', model: 'top', view: 'top', side: 'left' });
    });

    it('puts a dock beside another as a strip as tall as it, moving when it widens', () => {
        const docks = [...editor(), dock('side', 'left', 100, 'scene')];
        let s = solve(docks, host);
        expect(rect(s, 'side')).toEqual({ x: 640, y: 0, width: 100, height: 600 });
        expect(s.center.width).toBe(420);
        docks[1].size = 300;
        s = solve(docks, host);
        expect(rect(s, 'side').x).toBe(600);
    });

    it('collapses a side strip to a handle on its edge, and a stacked dock to its title', () => {
        const docks = editor();
        docks[1].collapsed = true;
        docks[2].collapsed = true;
        let s = solve(docks, host);
        expect(s.center.width).toBe(780);
        expect(s.docks.get('scene')!.handle).toEqual({ x: 986, y: 272, width: 14, height: 56 });
        // (the docks in its column fold away with it, without handles of their own)
        expect(s.docks.get('model')!.hidden && !s.docks.get('model')!.handle).toBe(true);

        docks[1].collapsed = false;
        s = solve(docks, host);
        expect(rect(s, 'model').height).toBe(26);
        expect(rect(s, 'scene').height).toBe(600 - 26 - 150);
    });

    it('makes no dock taller than its content, packing the stack and leaving the rest at the bottom', () => {
        const heights: Record<string, number> = { palette: 400, scene: 90, model: 200, view: 150 };
        const s = solve(editor(), host, (id) => heights[id]);
        expect(rect(s, 'palette')).toEqual({ x: 0, y: 0, width: 220, height: 400 });
        expect(rect(s, 'scene')).toEqual({ x: 740, y: 0, width: 260, height: 90 });
        expect(rect(s, 'model')).toEqual({ x: 740, y: 90, width: 260, height: 200 });
        expect(rect(s, 'view')).toEqual({ x: 740, y: 290, width: 260, height: 150 });
        // (room left over below: each grows downward, into it)
        expect([s.docks.get('model')!.grow, s.docks.get('view')!.grow]).toEqual(['bottom', 'bottom']);
        // the center keeps its full height
        expect(s.center).toEqual({ x: 220, y: 0, width: 520, height: 600 });
    });

    it('lets content taller than the room fill it (and scroll), growing upward as before', () => {
        const heights: Record<string, number> = { scene: 1000, model: 500, view: 500 };
        const s = solve(editor(), host, (id) => heights[id]);
        expect(rect(s, 'model').height).toBe(220); // (its size: smaller than its content)
        expect(rect(s, 'scene')).toEqual({ x: 740, y: 0, width: 260, height: 230 });
        expect(s.docks.get('model')!.grow).toBe('top');
    });

    it('makes a top or bottom strip no taller than its content', () => {
        const s = solve([dock('bar', 'top', 200), dock('side', 'left', 100)], host, (id) => (id === 'bar' ? 60 : undefined));
        expect(rect(s, 'bar')).toEqual({ x: 0, y: 0, width: 1000, height: 60 });
        expect(s.center).toEqual({ x: 100, y: 60, width: 900, height: 540 });
    });

    it('keeps the center at least CENTER_MIN wide', () => {
        const s = solve([dock('a', 'left', 600), dock('b', 'right', 600)], host);
        expect(s.center.width).toBe(120);
    });
});

describe('moveDock', () => {
    it('leaves docks that are held by something else behind: the first takes its place', () => {
        const docks = editor();
        const s = solve(docks, host);
        const moved = moveDock(docks, s, 'scene', { anchor: null, edge: 'left' });
        expect(moved.map((d) => [d.id, d.anchor, d.edge])).toEqual([
            ['scene', null, 'left'], ['palette', null, 'left'], ['model', null, 'right'], ['view', 'model', 'bottom'],
        ]);
        const after = solve(moved, host);
        expect(rect(after, 'scene').x).toBe(0);
        expect(rect(after, 'model')).toEqual({ x: 780, y: 0, width: 220, height: 450 });
    });

    it('turns a dock onto an edge the other way with the size it had that way', () => {
        const docks = editor();
        const s = solve(docks, host);
        const moved = moveDock(docks, s, 'palette', { anchor: null, edge: 'bottom' });
        expect(moved.find((d) => d.id === 'palette')!.size).toBe(400); // (600 tall, at most 400)
        const view = moveDock(docks, s, 'view', { anchor: 'palette', edge: 'bottom' }).find((d) => d.id === 'view')!;
        expect([view.anchor, view.edge, view.size]).toEqual(['palette', 'bottom', 150]);
    });

    it('refuses to anchor a dock to itself or to one anchored to it', () => {
        const docks = editor();
        const s = solve(docks, host);
        expect(moveDock(docks, s, 'scene', { anchor: 'view', edge: 'left' })).toBe(docks);
    });

    it('takes along the docks held only by it', () => {
        // a made-up layout: "b" sits against "a" and nothing else
        const docks = [dock('a', 'right', 200), dock('b', 'left', 100, 'a'), dock('c', 'bottom', 100, 'a')];
        const s: Solved = {
            host, center: { x: 0, y: 0, width: 600, height: 600 },
            docks: new Map([
                ['a', { state: docks[0], rect: { x: 800, y: 0, width: 200, height: 500 }, slice: { x: 700, y: 0, width: 300, height: 600 }, grow: 'left', hidden: false }],
                ['b', { state: docks[1], rect: { x: 700, y: 200, width: 100, height: 100 }, slice: { x: 700, y: 200, width: 100, height: 100 }, grow: 'left', hidden: false }],
                ['c', { state: docks[2], rect: { x: 800, y: 500, width: 200, height: 100 }, slice: { x: 800, y: 500, width: 200, height: 100 }, grow: 'top', hidden: false }],
            ]),
        };
        expect([...travellers(docks, s, 'a')].sort()).toEqual(['a', 'b']);
        const moved = moveDock(docks, s, 'a', { anchor: null, edge: 'top' });
        expect(moved.find((d) => d.id === 'b')!.anchor).toBe('a');
        expect(moved.find((d) => d.id === 'c')).toMatchObject({ anchor: null, edge: 'right' });
    });
});

describe('dropTargetAt', () => {
    it('finds host edges near the border, else the nearest edge of the dock under the pointer', () => {
        const docks = editor();
        const s = solve(docks, host);
        expect(dropTargetAt(docks, s, 'palette', 990, 300)).toEqual({ anchor: null, edge: 'right' });
        expect(dropTargetAt(docks, s, 'palette', 850, 440)).toEqual({ anchor: 'model', edge: 'bottom' });
        expect(dropTargetAt(docks, s, 'palette', 750, 300)).toEqual({ anchor: 'model', edge: 'left' });
        expect(dropTargetAt(docks, s, 'palette', 500, 300)).toBeNull();
        // not onto itself or the ones anchored to it
        expect(dropTargetAt(docks, s, 'scene', 850, 520)).toBeNull();
    });
});

describe('validate', () => {
    it('takes a good saved layout and refuses broken ones', () => {
        const ids = ['palette', 'scene', 'model', 'view'];
        expect(validate(editor(), ids)).toEqual(editor());
        expect(validate(editor().slice(1), ids)).toBeNull();
        expect(validate([...editor().slice(0, 3), dock('other', 'left', 100)], ids)).toBeNull();
        const loop = editor(); loop[1].anchor = 'view';
        expect(validate(loop, ids)).toBeNull();
        expect(validate('nope', ids)).toBeNull();
    });
});
