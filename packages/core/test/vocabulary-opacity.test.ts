import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the element opacity family (task 027). Expected values are
// written by hand from docs/specs/sintaxe.md (R21, 5.8, 5.9, 7.1, 7.6) and
// funcionamento-interno.md (R32, section 5.7): `opacity-N` with N in 0, 25,
// 50, 75, 100 becomes `opacity` from 0 to 1 (D98).

type Diag = readonly [code: string, start: number, end: number];

function ir(opacity: number) {
  return {
    style: { layers: [{ when: [], declarations: { opacity } }] },
    props: { layers: [] },
    diagnostics: [],
  };
}

const EMPTY_STYLE = { layers: [] };
const EMPTY_PROPS = { layers: [] };

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

describe('opacity scale (R32, 5.7, 7.1)', () => {
  it.each<[string, number]>([
    ['opacity-0', 0],
    ['opacity-25', 0.25],
    ['opacity-50', 0.5],
    ['opacity-75', 0.75],
    ['opacity-100', 1],
  ])('%s', (look, value) => {
    expect(resolveLook(look)).toStrictEqual(ir(value));
  });

  it('tolerates extra whitespace', () => {
    expect(resolveLook('  opacity-50\t')).toStrictEqual(ir(0.5));
  });

  it('opacity-0 is kept (zero is a real value, not "absent")', () => {
    expect(resolveLook('opacity-0').style.layers).toHaveLength(1);
  });

  it('never emits anything other than `opacity`', () => {
    const decl = resolveLook('opacity-75').style.layers[0]?.declarations;
    expect(Object.keys(decl ?? {})).toStrictEqual(['opacity']);
  });
});

describe('value outside the scale gives AW103 (R27 analog, 7.6)', () => {
  it.each<[string, number]>([
    ['opacity-30', 10],
    ['opacity-1', 9],
    ['opacity-10', 10],
    ['opacity-99', 10],
    ['opacity-101', 11],
    ['opacity-200', 11],
  ])('%s is AW103[0,%i) with an empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW103', 0, end]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  it('a valid class next to an invalid one still applies', () => {
    expect(resolveLook('opacity-50 opacity-30').style).toStrictEqual(
      ir(0.5).style,
    );
    expect(diagsOf('opacity-50 opacity-30')).toStrictEqual([['AW103', 11, 21]]);
  });
});

// R21 does not list `opacity` among the families that accept `=`.
describe('free value is not accepted (R21, AW009)', () => {
  it.each<[string, number]>([
    ['opacity=50', 10],
    ['opacity=0.5', 11],
  ])('%s is AW009[0,%i) with an empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual([['AW009', 0, end]]);
    // R70: AW009 carries no suggestion in phase 1.
    expect(result.diagnostics[0]?.suggestion).toBeUndefined();
  });
});

// R72: AW103 is only for integers without a leading zero; a badly written
// suffix is an unknown class (AW101).
describe('badly written suffix is AW101 (R72)', () => {
  it.each<[string, number]>([
    ['opacity-030', 11],
    ['opacity-050', 11],
    ['opacity-00', 10],
    ['opacity-50.5', 12],
  ])('%s is AW101[0,%i) with an empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual([['AW101', 0, end]]);
  });
});

describe('invariants', () => {
  it('is deterministic', () => {
    expect(resolveLook('opacity-25')).toStrictEqual(resolveLook('opacity-25'));
  });

  it('uppercase is an unknown class (R2)', () => {
    expect(diagsOf('Opacity-50')).toStrictEqual([['AW101', 0, 10]]);
    expect(resolveLook('Opacity-50').style).toStrictEqual(EMPTY_STYLE);
  });

  // Attempts to break the grammar: none may throw or emit an `opacity`.
  it.each([
    'opacity',
    'opacity-',
    'opacity--50',
    'opacity-50-50',
    'opacity-050',
    'opacity-50.5',
    'opacity-5e1',
    'opacity-high',
    'opacity==50',
    'opacity_50',
    'opacity-NaN',
    `${'opacity-50 '.repeat(500)}opacity-30`,
  ])('does not throw on %j', (look) => {
    const result = resolveLook(look);
    expect(Array.isArray(result.diagnostics)).toBe(true);
    for (const layer of result.style.layers) {
      const value = (layer.declarations as { opacity?: unknown }).opacity;
      if (value !== undefined) {
        expect([0, 0.25, 0.5, 0.75, 1]).toContain(value);
      }
    }
  });

  it.each(['opacity-', 'opacity--50', 'opacity-high', 'opacity-NaN'])(
    '%s produces no style and at least one error',
    (look) => {
      const result = resolveLook(look);
      expect(result.style).toStrictEqual(EMPTY_STYLE);
      expect(result.diagnostics.length).toBeGreaterThan(0);
    },
  );
});
