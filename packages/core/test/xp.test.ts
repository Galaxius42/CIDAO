import { describe, expect, it } from 'vitest';
import { levelFromXp, xpForLevel } from '../src';

describe('xp', () => {
  it('suit la courbe 50·L·(L−1)', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(300);
  });
  it('calcule niveau et progression', () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, current: 0, needed: 100 });
    expect(levelFromXp(150)).toMatchObject({ level: 2, current: 50, needed: 200, progress: 0.25 });
  });
});
