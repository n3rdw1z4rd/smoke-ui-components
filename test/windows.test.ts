import { describe, expect, it } from 'vitest';
import { fromSpec, groupOf, HOST, moveWindow, resizeWindow, resolve, validate, type DockState } from '../src/docks/windows';

const host = { x: 0, y: 0, width: 1000, height: 600 };
/** the voxel editor's: Palette on the left; Scene top right, Model under it, View under that */
const editor = (): DockState[] => [
    fromSpec({ id: 'palette', width: 220, left: HOST, top: HOST }),
    fromSpec({ id: 'scene', width: 260, right: HOST, top: HOST }),
    fromSpec({ id: 'model', width: 260, right: HOST, below: 'scene' }),
    fromSpec({ id: 'view', width: 260, right: HOST, below: 'model' }),
];
const heights: Record<string, number> = { palette: 400, scene: 90, model: 200, view: 150 };
const natural = (id: string) => heights[id];

describe('resolve', () => {
    it('puts snapped windows where their snaps say, as tall as their content', () => {
        const r = resolve(editor(), host, natural);
        expect(r.get('palette')).toEqual({ x: 0, y: 0, width: 220, height: 400 });
        expect(r.get('scene')).toEqual({ x: 740, y: 0, width: 260, height: 90 });
        expect(r.get('model')).toEqual({ x: 740, y: 90, width: 260, height: 200 });
        expect(r.get('view')).toEqual({ x: 740, y: 290, width: 260, height: 150 });
    });

    it('keeps right-snapped windows on the right as the host widens', () => {
        const r = resolve(editor(), { ...host, width: 1400 }, natural);
        expect(r.get('view')!.x).toBe(1140);
    });

    it('moves the windows under one up when it rolls up', () => {
        const docks = editor();
        docks[1].collapsed = true;
        const r = resolve(docks, host, natural);
        expect(r.get('scene')!.height).toBe(26);
        expect(r.get('model')!.y).toBe(26);
        expect(r.get('view')!.y).toBe(226);
    });

    it('caps a window at its own height, and keeps free windows inside the host', () => {
        const docks = [{ ...fromSpec({ id: 'a', width: 300, height: 120 }), x: 900, y: 590 }];
        expect(resolve(docks, host, () => 500).get('a')).toEqual({ x: 700, y: 574, width: 300, height: 26 });
        expect(resolve([{ ...docks[0], y: 10 }], host, () => 500).get('a')!.height).toBe(120);
    });

    it('frees a snap to a window round in a loop', () => {
        const a: DockState = { ...fromSpec({ id: 'a', width: 200, below: 'b' }), x: 5, y: 7 };
        const b: DockState = { ...fromSpec({ id: 'b', width: 200, below: 'a' }), x: 300, y: 9 };
        const r = resolve([a, b], host, () => 50);
        // (one of them free where it was, the other under it)
        expect([r.get('a')!.y, r.get('b')!.y]).toEqual([59, 9]);
    });
});

describe('groupOf', () => {
    it('takes along windows held only by the one moved', () => {
        const docks = editor();
        // Model and View are held by the screen's right edge too: they stay
        expect([...groupOf(docks, 'scene')]).toEqual(['scene']);
        // free on x, under Scene: it comes along, and what hangs off it
        docks[2].snapX = undefined;
        docks[3].snapX = { to: 'model', mine: 'left', theirs: 'left' };
        expect([...groupOf(docks, 'scene')].sort()).toEqual(['model', 'scene', 'view']);
    });
});

describe('moveWindow', () => {
    it('moves freely, and lets go of the windows that stay', () => {
        const docks = editor();
        const rects = resolve(docks, host, natural);
        const { docks: moved, guides } = moveWindow(docks, rects, host, 'scene', -300, 200);
        const scene = moved.find((d) => d.id === 'scene')!;
        expect([scene.x, scene.y, scene.snapX, scene.snapY]).toEqual([440, 200, undefined, undefined]);
        expect(guides).toEqual([]);
        // Model stays where it was, free on y now, still on the right edge
        const model = moved.find((d) => d.id === 'model')!;
        expect([model.y, model.snapY, model.snapX?.to]).toEqual([90, undefined, HOST]);
        expect(resolve(moved, host, natural).get('model')).toEqual(rects.get('model'));
    });

    it('snaps edges near the screen or another window, and shows the line', () => {
        const docks = editor();
        const rects = resolve(docks, host, natural);
        // the palette dragged to just short of Scene's left side, level with Model
        const { docks: moved, guides } = moveWindow(docks, rects, host, 'palette', 514, 94);
        const p = moved.find((d) => d.id === 'palette')!;
        expect(p.snapX).toEqual({ to: 'scene', mine: 'right', theirs: 'left' });
        // (Scene's bottom and Model's top are the same line: the first found)
        expect(p.snapY).toEqual({ to: 'scene', mine: 'top', theirs: 'bottom' });
        expect(guides).toEqual([{ axis: 'x', at: 740 }, { axis: 'y', at: 90 }]);
        expect(resolve(moved, host, natural).get('palette')).toMatchObject({ x: 520, y: 90 });
    });

    it('carries the windows held only by it', () => {
        const docks = editor();
        docks[2].snapX = { to: 'scene', mine: 'left', theirs: 'left' };
        const rects = resolve(docks, host, natural);
        const { docks: moved } = moveWindow(docks, rects, host, 'scene', -400, 100);
        const after = resolve(moved, host, natural);
        expect(after.get('model')).toMatchObject({ x: 340, y: 190 });
        // View is held by the right edge: it stays, let go of Model
        expect(after.get('view')).toEqual(rects.get('view'));
    });
});

describe('resizeWindow', () => {
    it('drags any edge, letting go of a snap on that edge and snapping to near ones', () => {
        const docks = editor();
        const rects = resolve(docks, host, natural);
        let { docks: d } = resizeWindow(docks, rects, host, 'palette', { right: true }, 80, 0);
        expect(resolve(d, host, natural).get('palette')!.width).toBe(300);
        // Scene's left edge, dragged left: its right stays on the screen's edge
        ({ docks: d } = resizeWindow(docks, rects, host, 'scene', { left: true }, -100, 0));
        expect(resolve(d, host, natural).get('scene')).toMatchObject({ x: 640, width: 360 });
        // Palette's right edge, dragged near Scene's left: it snaps there
        ({ docks: d } = resizeWindow(docks, rects, host, 'palette', { right: true }, 515, 0));
        expect(resolve(d, host, natural).get('palette')!.width).toBe(740);
    });

    it('stops at the content going down, and the windows under it follow', () => {
        const docks = editor();
        const rects = resolve(docks, host, natural);
        let { docks: d } = resizeWindow(docks, rects, host, 'model', { bottom: true }, 0, -60);
        let r = resolve(d, host, natural);
        expect([r.get('model')!.height, r.get('view')!.y]).toEqual([140, 230]);
        ({ docks: d } = resizeWindow(d, r, host, 'model', { bottom: true }, 0, 300));
        r = resolve(d, host, natural);
        expect([r.get('model')!.height, r.get('view')!.y]).toEqual([200, 290]);
    });

    it('makes a window snapped beside the dragged edge give way', () => {
        const docks = [
            fromSpec({ id: 'a', width: 200, left: HOST, top: HOST }),
            fromSpec({ id: 'b', width: 300, rightOf: 'a', top: HOST }),
        ];
        const rects = resolve(docks, host, () => 100);
        const { docks: d } = resizeWindow(docks, rects, host, 'a', { right: true }, 50, 0);
        expect(resolve(d, host, () => 100).get('b')).toMatchObject({ x: 250, width: 250 });
    });
});

describe('validate', () => {
    it('takes a good saved layout and refuses broken ones', () => {
        const ids = ['palette', 'scene', 'model', 'view'];
        expect(validate(JSON.parse(JSON.stringify(editor())), ids)).toEqual(editor());
        expect(validate(editor().slice(1), ids)).toBeNull();
        const bad = editor(); bad[2].snapY = { to: 'nobody', mine: 'top', theirs: 'bottom' };
        expect(validate(bad, ids)).toBeNull();
        const wrongAxis = editor(); wrongAxis[2].snapY = { to: 'scene', mine: 'left', theirs: 'left' };
        expect(validate(wrongAxis, ids)).toBeNull();
    });
});
