import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the border width family (task 027). Expected values are
// written by hand from docs/specs/sintaxe.md (R21, R31, R54, R62, 4.2, 5.6,
// 7.1, 7.2, 7.6) and funcionamento-interno.md (R12, section 5.7). Border
// colors (`border-<role>`) belong to the color family and are not covered.

type Width = number;
type Sides = { top?: Width; right?: Width; bottom?: Width; left?: Width };
type Diag = readonly [code: string, start: number, end: number];

function declarations(sides: Sides): Record<string, number> {
  const out: Record<string, number> = {};
  if (sides.top !== undefined) out.borderTopWidth = sides.top;
  if (sides.right !== undefined) out.borderRightWidth = sides.right;
  if (sides.bottom !== undefined) out.borderBottomWidth = sides.bottom;
  if (sides.left !== undefined) out.borderLeftWidth = sides.left;
  return out;
}

function ir(sides: Sides) {
  return {
    style: { layers: [{ when: [], declarations: declarations(sides) }] },
    props: { layers: [] },
    diagnostics: [],
  };
}

const EMPTY_STYLE = { layers: [] };
const EMPTY_PROPS = { layers: [] };

function all(n: Width): Sides {
  return { top: n, right: n, bottom: n, left: n };
}

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

describe('border width on the four sides (R62, 7.1, 5.7)', () => {
  it.each<[string, Sides]>([
    ['border', all(1)],
    ['border-0', all(0)],
    ['border-2', all(2)],
    ['border-4', all(4)],
  ])('%s', (look, sides) => {
    expect(resolveLook(look)).toStrictEqual(ir(sides));
  });

  it('tolerates extra whitespace around the class', () => {
    expect(resolveLook('  border-2 \t')).toStrictEqual(ir(all(2)));
  });
});

describe('border width by axis (R31, R62, 7.1)', () => {
  it.each<[string, Sides]>([
    ['border-x', { left: 1, right: 1 }],
    ['border-y', { top: 1, bottom: 1 }],
    ['border-x-0', { left: 0, right: 0 }],
    ['border-x-2', { left: 2, right: 2 }],
    ['border-x-4', { left: 4, right: 4 }],
    ['border-y-0', { top: 0, bottom: 0 }],
    ['border-y-2', { top: 2, bottom: 2 }],
    ['border-y-4', { top: 4, bottom: 4 }],
  ])('%s', (look, sides) => {
    expect(resolveLook(look)).toStrictEqual(ir(sides));
  });
});

describe('border width by side (R31, R62, 7.1)', () => {
  it.each<[string, Sides]>([
    ['border-top', { top: 1 }],
    ['border-bottom', { bottom: 1 }],
    ['border-left', { left: 1 }],
    ['border-right', { right: 1 }],
    ['border-top-0', { top: 0 }],
    ['border-top-2', { top: 2 }],
    ['border-top-4', { top: 4 }],
    ['border-bottom-0', { bottom: 0 }],
    ['border-bottom-2', { bottom: 2 }],
    ['border-bottom-4', { bottom: 4 }],
    ['border-left-0', { left: 0 }],
    ['border-left-2', { left: 2 }],
    ['border-left-4', { left: 4 }],
    ['border-right-0', { right: 0 }],
    ['border-right-2', { right: 2 }],
    ['border-right-4', { right: 4 }],
  ])('%s', (look, sides) => {
    expect(resolveLook(look)).toStrictEqual(ir(sides));
  });
});

describe('free value (R21, R54, D139, 7.2)', () => {
  it.each<[string, Sides]>([
    ['border=3', all(3)],
    ['border=0', all(0)],
    ['border=1', all(1)],
    ['border=7', all(7)],
    ['border=10.5', all(10.5)],
    ['border=0.5', all(0.5)],
    ['border-x=3', { left: 3, right: 3 }],
    ['border-y=5', { top: 5, bottom: 5 }],
    ['border-top=3', { top: 3 }],
    ['border-bottom=6', { bottom: 6 }],
    ['border-left=0', { left: 0 }],
    ['border-right=1.5', { right: 1.5 }],
  ])('%s', (look, sides) => {
    expect(resolveLook(look)).toStrictEqual(ir(sides));
  });
});

// Different properties never conflict, so the result is just the union.
describe('combining classes of disjoint sides (R35, R36)', () => {
  it('border-x border-y-2', () => {
    expect(resolveLook('border-x border-y-2')).toStrictEqual(
      ir({ left: 1, right: 1, top: 2, bottom: 2 }),
    );
  });

  it('border-top-4 border-bottom-2', () => {
    expect(resolveLook('border-top-4 border-bottom-2')).toStrictEqual(
      ir({ top: 4, bottom: 2 }),
    );
  });
});

describe('value outside the scale gives AW103 (R62, D139, 7.6)', () => {
  it.each<[string, string]>([
    ['border-1', 'border=1'],
    ['border-3', 'border=3'],
    ['border-x-3', 'border-x=3'],
    ['border-y-5', 'border-y=5'],
    ['border-top-3', 'border-top=3'],
    ['border-left-6', 'border-left=6'],
  ])('%s suggests the free value %s', (look, suggestion) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(result.diagnostics).toHaveLength(1);
    const [d] = result.diagnostics;
    expect(d?.code).toBe('AW103');
    expect(d?.severity).toBe('error');
    expect(d?.position).toStrictEqual({ start: 0, end: look.length });
    expect(d?.suggestion).toBe(suggestion);
  });

  // The spec does not fix the suggestion of these forms.
  it.each(['border-x-1', 'border-top-1', 'border-8', 'border-16'])(
    '%s is AW103 over the whole token with an empty IR',
    (look) => {
      const result = resolveLook(look);
      expect(result.style).toStrictEqual(EMPTY_STYLE);
      expect(result.props).toStrictEqual(EMPTY_PROPS);
      expect(diagsOf(look)).toStrictEqual([['AW103', 0, look.length]]);
    },
  );

  it('a valid class next to an invalid one still applies', () => {
    const result = resolveLook('border-2 border-y-3');
    expect(result.style).toStrictEqual(ir(all(2)).style);
    expect(diagsOf('border-2 border-y-3')).toStrictEqual([['AW103', 9, 19]]);
  });

  it('reports every invalid class, each with its own span', () => {
    expect(diagsOf('border-3 border-1')).toStrictEqual([
      ['AW103', 0, 8],
      ['AW103', 9, 17],
    ]);
  });
});

// R72: AW103 is only for integers without a leading zero; a badly written
// suffix is an unknown class (AW101).
describe('badly written suffix is AW101 (R72)', () => {
  it.each([
    'border-02',
    'border-00',
    'border-x-02',
    'border-top-04',
    'border-2.5',
  ])('%s is AW101 over the whole token with an empty IR', (look) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual([['AW101', 0, look.length]]);
  });
});

describe('malformed free value (R54, 7.6)', () => {
  it.each<[string, Diag[]]>([
    ['border=', [['AW007', 0, 7]]],
    ['border-x=', [['AW007', 0, 9]]],
    ['border=abc', [['AW008', 0, 10]]],
    ['border=-1', [['AW008', 0, 9]]],
    ['border=10rem', [['AW008', 0, 12]]],
    ['border=3,5', [['AW008', 0, 10]]],
    ['border=.5', [['AW008', 0, 9]]],
    ['border-top=-2', [['AW008', 0, 13]]],
  ])('%s gives the error and an empty IR', (look, expected) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual(expected);
  });
});

describe('invariants', () => {
  const LOOKS = [
    'border',
    'border-0',
    'border-2',
    'border-4',
    'border-x',
    'border-y-2',
    'border-top',
    'border-left-4',
    'border=3',
    'border-x=9',
    'border-top=1.5',
  ];

  // R12: no single `borderWidth`, no axis shortcut, always explicit sides.
  it.each(LOOKS)(
    '%s never emits borderWidth or axis shortcuts (R12)',
    (look) => {
      const layers = resolveLook(look).style.layers;
      expect(layers).toHaveLength(1);
      const keys = Object.keys(layers[0]?.declarations ?? {});
      expect(keys.length).toBeGreaterThan(0);
      for (const key of keys) {
        expect([
          'borderTopWidth',
          'borderRightWidth',
          'borderBottomWidth',
          'borderLeftWidth',
        ]).toContain(key);
      }
    },
  );

  it('is deterministic', () => {
    expect(resolveLook('border-x-2 border-top')).toStrictEqual(
      resolveLook('border-x-2 border-top'),
    );
  });

  // Attempts to break the class grammar: none may throw, and none may emit a
  // single-valued `borderWidth`.
  it.each([
    'border-',
    'border--2',
    'border-x-',
    'border-x--2',
    'border==3',
    'border=3=3',
    'border-top-top',
    'border-x-y',
    'border-2-2',
    'Border-2',
    'BORDER',
    'border_2',
    'border-02',
    'border-2.5',
    'border=\t',
    'border-x-2 border-x-',
    `${'border-2 '.repeat(500)}border-3`,
  ])('does not throw on %j', (look) => {
    const result = resolveLook(look);
    expect(Array.isArray(result.diagnostics)).toBe(true);
    for (const layer of result.style.layers) {
      expect(layer.declarations).not.toHaveProperty('borderWidth');
      expect(layer.declarations).not.toHaveProperty('borderHorizontalWidth');
    }
  });

  it('uppercase is an unknown class (R2)', () => {
    expect(diagsOf('Border-2')).toStrictEqual([['AW101', 0, 8]]);
    expect(resolveLook('Border-2').style).toStrictEqual(EMPTY_STYLE);
  });

  it('start and end are not sides in this phase (R32): no style is produced', () => {
    for (const look of ['border-start', 'border-end', 'border-start-2']) {
      const result = resolveLook(look);
      expect(result.style).toStrictEqual(EMPTY_STYLE);
      expect(result.diagnostics).toHaveLength(1);
      expect(result.diagnostics[0]?.severity).toBe('error');
    }
  });
});
