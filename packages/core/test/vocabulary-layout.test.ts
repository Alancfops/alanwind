import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the layout vocabulary (task 022). Expected values come from
// docs/specs/funcionamento-interno.md section 5.5 (R23, R25, R46) and
// docs/specs/sintaxe.md (R34, R58, R59, R51, sections 5.2 and 7.1), written by
// hand. Direction-dependent translation (center-x, x-start...) and conflicts
// belong to tasks 031 and 029, so they are not covered here.

type Declarations = Record<string, string | number>;

const EMPTY_PROPS = { layers: [] } as const;

function styleOf(declarations: Declarations) {
  return { layers: [{ when: [], declarations }] };
}

// funcionamento-interno.md, section 5.5 (rows that do not depend on direction)
describe('layout IR without direction dependence (section 5.5)', () => {
  it.each<[string, Declarations]>([
    ['center', { justifyContent: 'center', alignItems: 'center' }], // R23
    ['between', { justifyContent: 'space-between' }],
    ['row between', { flexDirection: 'row', justifyContent: 'space-between' }],
    ['wrap', { flexWrap: 'wrap' }],
    ['fill', { flex: 1 }], // R46
    ['row', { flexDirection: 'row' }], // D18, D62
    ['col', { flexDirection: 'column' }], // D18, D62
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf(declarations),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

// R23 / section 5.5 ("col medium(row) center"): both axes of center are
// direction-independent, so the direction never changes center's declarations.
describe('center is the same in either direction (R23)', () => {
  it.each<[string, Declarations]>([
    [
      'row center',
      {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      },
    ],
    [
      'col center',
      {
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      },
    ],
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf(declarations),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

// sintaxe.md 5.9: row/col, fill and wrap are single-level and touch distinct
// properties, so they never conflict with each other.
describe('independent classes combine (5.9)', () => {
  it.each<[string, Declarations]>([
    ['row wrap', { flexDirection: 'row', flexWrap: 'wrap' }],
    ['wrap fill', { flexWrap: 'wrap', flex: 1 }],
    ['fill wrap', { flexWrap: 'wrap', flex: 1 }],
    ['row wrap fill', { flexDirection: 'row', flexWrap: 'wrap', flex: 1 }],
    [
      'col between',
      { flexDirection: 'column', justifyContent: 'space-between' },
    ],
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf(declarations),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

// Whitespace is only a separator (sintaxe R1/R2).
describe('extra whitespace', () => {
  it.each<[string]>([['  fill  '], ['\tfill\n'], [' fill ']])('%j', (look) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf({ flex: 1 }),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

// Without a direction, the final direction is column (R25, D62); the layout
// classes of this task never invent a flexDirection on their own.
describe('no direction declared adds no flexDirection (R25)', () => {
  it.each<[string]>([['center'], ['between'], ['wrap'], ['fill']])(
    '%s',
    (look) => {
      const [layer] = resolveLook(look).style.layers;
      expect(layer?.declarations).not.toHaveProperty('flexDirection');
    },
  );
});

// sintaxe.md 7.1 and R51: unknown names give AW101; the suggestion is the
// closest valid candidate within edit distance 2, ties by alphabetical order.
describe('invalid classes close to the layout vocabulary (R51)', () => {
  it.each<[string, string | undefined]>([
    ['rows', 'row'],
    ['center-z', 'center-x'], // tie with center-y, alphabetical wins
    ['x-middle', undefined], // no candidate within distance 2
    ['cols', 'col'],
    ['centre', 'center'], // adjacent swap counts 1 (Damerau)
    ['fil', 'fill'],
    ['betwen', 'between'],
  ])('%s', (look, suggestion) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual({ layers: [] });
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(result.diagnostics).toHaveLength(1);
    const [diag] = result.diagnostics;
    expect(diag?.code).toBe('AW101');
    expect(diag?.position).toStrictEqual({ start: 0, end: look.length });
    expect(diag?.suggestion).toBe(suggestion);
  });

  it('a valid layout class beside an invalid one keeps the valid one', () => {
    const result = resolveLook('fill rows');
    expect(result.style).toStrictEqual(styleOf({ flex: 1 }));
    expect(result.diagnostics.map((d) => [d.code, d.position.start])).toEqual([
      ['AW101', 5],
    ]);
    expect(result.diagnostics[0]?.suggestion).toBe('row');
  });

  it.each<[string]>([['Row'], ['FILL'], ['row_'], ['x_start'], ['wrap-2']])(
    '%s is not a layout class (names are case-sensitive and exact)',
    (look) => {
      const result = resolveLook(look);
      expect(result.style).toStrictEqual({ layers: [] });
      expect(result.diagnostics.map((d) => d.code)).toEqual(['AW101']);
    },
  );
});
