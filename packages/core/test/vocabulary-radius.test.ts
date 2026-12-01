import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the radius family (task 027). Expected values are written by
// hand from docs/specs/sintaxe.md (R21, R54, R63, 5.8, 5.9, 7.1, 7.2, 7.6) and
// funcionamento-interno.md (R12, R36, R47, section 5.7). The scale is
// none 0, sm 4, md 8, lg 12, xl 16, full 9999 (D44, D98).

type Corner = 'TopLeft' | 'TopRight' | 'BottomLeft' | 'BottomRight';
type Diag = readonly [code: string, start: number, end: number];

const SCALE: ReadonlyArray<readonly [string, number]> = [
  ['none', 0],
  ['sm', 4],
  ['md', 8],
  ['lg', 12],
  ['xl', 16],
  ['full', 9999],
];

function ir(corners: readonly Corner[], value: number) {
  const declarations: Record<string, number> = {};
  for (const corner of corners) declarations[`border${corner}Radius`] = value;
  return {
    style: { layers: [{ when: [], declarations }] },
    props: { layers: [] },
    diagnostics: [],
  };
}

const EMPTY_STYLE = { layers: [] };
const EMPTY_PROPS = { layers: [] };

const ALL: readonly Corner[] = [
  'TopLeft',
  'TopRight',
  'BottomLeft',
  'BottomRight',
];

const SIDES: ReadonlyArray<readonly [string, readonly Corner[]]> = [
  ['top', ['TopLeft', 'TopRight']],
  ['bottom', ['BottomLeft', 'BottomRight']],
  ['left', ['TopLeft', 'BottomLeft']],
  ['right', ['TopRight', 'BottomRight']],
];

const CORNERS: ReadonlyArray<readonly [string, Corner]> = [
  ['top-left', 'TopLeft'],
  ['top-right', 'TopRight'],
  ['bottom-left', 'BottomLeft'],
  ['bottom-right', 'BottomRight'],
];

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

describe('round on the four corners (R47, R36, 7.1)', () => {
  it.each(SCALE)('round-%s = %i', (size, value) => {
    expect(resolveLook(`round-${size}`)).toStrictEqual(ir(ALL, value));
  });
});

describe('round on two corners of a side (R63, R47, 7.1)', () => {
  const cases = SIDES.flatMap(([side, corners]) =>
    SCALE.map(([size, value]) => [side, size, corners, value] as const),
  );
  it.each(cases)('round-%s-%s', (side, size, corners, value) => {
    expect(resolveLook(`round-${side}-${size}`)).toStrictEqual(
      ir(corners, value),
    );
  });
});

describe('round on a single corner (R63, R47, 7.1)', () => {
  const cases = CORNERS.flatMap(([name, corner]) =>
    SCALE.map(([size, value]) => [name, size, corner, value] as const),
  );
  it.each(cases)('round-%s-%s', (name, size, corner, value) => {
    expect(resolveLook(`round-${name}-${size}`)).toStrictEqual(
      ir([corner], value),
    );
  });
});

describe('golden rows of the specs', () => {
  it.each<[string, readonly Corner[], number]>([
    // funcionamento-interno 5.7
    ['round-full', ALL, 9999],
    ['round-md', ALL, 8],
    ['round-top-lg', ['TopLeft', 'TopRight'], 12],
    ['round-bottom-left-md', ['BottomLeft'], 8],
    // sintaxe 7.1
    ['round-bottom-md', ['BottomLeft', 'BottomRight'], 8],
    ['round-left-lg', ['TopLeft', 'BottomLeft'], 12],
    ['round-top-left-lg', ['TopLeft'], 12],
  ])('%s', (look, corners, value) => {
    expect(resolveLook(look)).toStrictEqual(ir(corners, value));
  });
});

describe('free value (R21, R54, 7.2)', () => {
  it.each<[string, number]>([
    ['round=10', 10],
    ['round=0', 0],
    ['round=3', 3],
    ['round=10.5', 10.5],
    ['round=9999', 9999],
    ['round=100', 100],
  ])('%s hits the four corners', (look, value) => {
    expect(resolveLook(look)).toStrictEqual(ir(ALL, value));
  });
});

// R21 lists `round` "e suas formas por lado e por canto" among the families
// that accept `=`; task 027 only names `round=V`. These rows follow R21 and
// R47 (two corners / one corner).
describe('free value by side and corner (R21)', () => {
  it.each<[string, readonly Corner[], number]>([
    ['round-top=6', ['TopLeft', 'TopRight'], 6],
    ['round-right=2', ['TopRight', 'BottomRight'], 2],
    ['round-top-left=5', ['TopLeft'], 5],
    ['round-bottom-right=20', ['BottomRight'], 20],
  ])('%s', (look, corners, value) => {
    expect(resolveLook(look)).toStrictEqual(ir(corners, value));
  });
});

// Different properties never conflict, so the result is just the union.
describe('combining classes of disjoint corners (R35, R36)', () => {
  it('round-top-lg round-bottom-sm', () => {
    const result = resolveLook('round-top-lg round-bottom-sm');
    expect(result.style).toStrictEqual({
      layers: [
        {
          when: [],
          declarations: {
            borderTopLeftRadius: 12,
            borderTopRightRadius: 12,
            borderBottomLeftRadius: 4,
            borderBottomRightRadius: 4,
          },
        },
      ],
    });
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('round-top-left-xl round-bottom-right-full', () => {
    expect(
      resolveLook('round-top-left-xl round-bottom-right-full').style,
    ).toStrictEqual({
      layers: [
        {
          when: [],
          declarations: {
            borderTopLeftRadius: 16,
            borderBottomRightRadius: 9999,
          },
        },
      ],
    });
  });
});

describe('value outside the scale gives AW103 (D44, 7.6)', () => {
  it.each<[string, number]>([
    ['round-2xl', 9],
    ['round-3xl', 9],
    ['round-0', 7],
    ['round-4', 7],
    ['round-12', 8],
    ['round-top-2xl', 13],
    ['round-left-5', 12],
    ['round-top-left-2xl', 18],
    ['round-bottom-right-7', 20],
  ])('%s is AW103[0,%i) with an empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW103', 0, end]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  it('a valid class next to an invalid one still applies', () => {
    const result = resolveLook('round-md round-2xl');
    expect(result.style).toStrictEqual(ir(ALL, 8).style);
    expect(diagsOf('round-md round-2xl')).toStrictEqual([['AW103', 9, 18]]);
  });
});

// R72, R73: AW103 is only for a well written integer or `Nxl`; any other
// suffix is an unknown class (AW101).
describe('badly written suffix is AW101 (R72, R73)', () => {
  it.each([
    'round-2abc',
    'round-2_x',
    'round-4xll',
    'round-top-9foo',
    'round-00',
  ])('%s is AW101 over the whole token with an empty IR', (look) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual([['AW101', 0, look.length]]);
  });
});

describe('malformed free value (R54, 7.6)', () => {
  it.each<[string, Diag[]]>([
    ['round=', [['AW007', 0, 6]]],
    ['round=abc', [['AW008', 0, 9]]],
    ['round=-4', [['AW008', 0, 8]]],
    ['round=1rem', [['AW008', 0, 10]]],
    ['round=1,5', [['AW008', 0, 9]]],
    ['round=.5', [['AW008', 0, 8]]],
  ])('%s gives the error and an empty IR', (look, expected) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual(expected);
  });
});

describe('invariants', () => {
  const LOOKS = [
    'round-md',
    'round-full',
    'round-none',
    'round-top-lg',
    'round-left-sm',
    'round-bottom-left-md',
    'round=10',
  ];

  // R12: never a single `borderRadius`; always the explicit corners.
  it.each(LOOKS)('%s never emits borderRadius (R12)', (look) => {
    const layers = resolveLook(look).style.layers;
    expect(layers).toHaveLength(1);
    const keys = Object.keys(layers[0]?.declarations ?? {});
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect([
        'borderTopLeftRadius',
        'borderTopRightRadius',
        'borderBottomLeftRadius',
        'borderBottomRightRadius',
      ]).toContain(key);
    }
  });

  it('is deterministic', () => {
    expect(resolveLook('round-top-lg round-bl')).toStrictEqual(
      resolveLook('round-top-lg round-bl'),
    );
  });

  it('shadow-none does not exist in phase 1 (R63): no style, one error', () => {
    const result = resolveLook('shadow-none');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  // Attempts to break the grammar: none may throw or emit `borderRadius`.
  it.each([
    'round-',
    'round--md',
    'round-top-',
    'round-top-left-',
    'round-md-md',
    'round-left-top-md',
    'round-top-bottom-md',
    'round-start-md',
    'round-end-md',
    'round==4',
    'Round-md',
    'ROUND-MD',
    'round_md',
    'round-MD',
    `${'round-md '.repeat(500)}round-2xl`,
  ])('does not throw on %j', (look) => {
    const result = resolveLook(look);
    expect(Array.isArray(result.diagnostics)).toBe(true);
    for (const layer of result.style.layers) {
      expect(layer.declarations).not.toHaveProperty('borderRadius');
    }
  });

  it('uppercase is an unknown class (R2)', () => {
    expect(diagsOf('Round-md')).toStrictEqual([['AW101', 0, 8]]);
    expect(resolveLook('Round-md').style).toStrictEqual(EMPTY_STYLE);
  });
});
