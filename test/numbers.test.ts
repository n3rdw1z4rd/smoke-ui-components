import { describe, expect, it } from 'vitest';
import { stepValue, wheelPixels } from '../src/numbers';

const none = { min: NaN, max: NaN, step: NaN };

describe('stepValue', () => {
    it('moves by whole steps, either way', () => {
        expect(stepValue(5, 1, { ...none, step: 1 })).toBe(6);
        expect(stepValue(5, -3, { ...none, step: 1 })).toBe(2);
        expect(stepValue(5, 2, { ...none, step: 5 })).toBe(15);
        expect(stepValue(5, 1, none)).toBe(6); // (no step: 1)
    });

    it('keeps within min and max', () => {
        expect(stepValue(250, 10, { min: 1, max: 256, step: 1 })).toBe(256);
        expect(stepValue(3, -10, { min: 1, max: 256, step: 1 })).toBe(1);
    });

    it('leaves no floating-point dust', () => {
        expect(stepValue(0.1, 2, { ...none, step: 0.1 })).toBe(0.3);
        expect(stepValue(0.25, 3, { ...none, step: 0.25 })).toBe(1);
        expect(stepValue(0.69, 1, { ...none, step: 0.25 })).toBe(0.94);
    });

    it('starts an empty field from min, or 0', () => {
        expect(stepValue(NaN, 1, { min: 4, max: NaN, step: 1 })).toBe(5);
        expect(stepValue(NaN, -1, none)).toBe(-1);
    });
});

describe('wheelPixels', () => {
    it('makes lines and pages px, and takes a sideways scroll (Shift + wheel) as one', () => {
        expect(wheelPixels({ deltaX: 0, deltaY: 100, deltaMode: 0 })).toBe(100);
        expect(wheelPixels({ deltaX: 0, deltaY: -3, deltaMode: 1 })).toBe(-120);
        expect(wheelPixels({ deltaX: 100, deltaY: 0, deltaMode: 0 })).toBe(100);
    });
});
