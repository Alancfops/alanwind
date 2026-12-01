import { describe, expect, it } from 'vitest';
import type { Condition, StyleLayer } from '../src';
import { resolveLook } from '../src';

// Golden tests of task 036: in `family=value` the family is checked before the
// value (R74). Expected values are written by hand from the spec, never taken
// from the implementation:
// - docs/specs/sintaxe.md R18, R19, R21 to R23, R50, R54, R70, R74, R76,
//   section 6 (notes on free values and suggestions, D188), 7.2 and 7.6
// Everything goes through `resolveLook` with the default theme. Message text is
// outside the contract (R40): no test compares it.

type Diag = readonly [code: string, start: number, end: number];

const EMPTY_STYLE = { layers: [] } as const;
const EMPTY_PROPS = { layers: [] } as const;

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

const HOVER: Condition = [{ kind: 'state', state: 'hover' }];
const DARK: Condition = [{ kind: 'scheme', scheme: 'dark' }];

const PAD = (n: number) => ({
  paddingTop: n,
  paddingRight: n,
  paddingBottom: n,
  paddingLeft: n,
});

const solid = (rgb: string, alpha = 1) => ({
  light: { rgb, alpha },
  dark: { rgb, alpha },
});

const byJson = (a: StyleLayer, b: StyleLayer) =>
  JSON.stringify(a) < JSON.stringify(b) ? -1 : 1;

/** Layers of a look, order-insensitive (ordering is task 033). */
const layersOf = (look: string) =>
  [...resolveLook(look).style.layers].sort(byJson);

// ---------------------------------------------------------------------------
// R74, step 1: the family does not take `=` -> AW009, whatever the value is
// ---------------------------------------------------------------------------
describe('`=` in a family that does not take it: AW009 (R74, R21, R70)', () => {
  it.each<[string, number]>([
    ['align=left', 10], // R74, 7.6
    ['font=mono', 9], // R74
    ['weight=600', 10], // 7.6
    // a value that would be invalid even in a family that takes `=`
    ['align=10rem', 11],
    ['weight=10,5', 11],
    ['font=#fff', 9],
  ])('%s -> AW009[0,%i), empty IR, no suggestion', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW009', 0, end]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
    // R70 (D192)
    expect(result.diagnostics[0]?.suggestion).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// R74, step 1: the family does not exist -> AW101, whatever the value is
// ---------------------------------------------------------------------------
describe('`=` in an unknown family: AW101 (R74)', () => {
  it.each<[string, number]>([
    ['foo=abc', 7],
    ['foo=600', 7],
    ['foo=10rem', 9],
    ['foo=#fff', 8],
  ])('%s -> AW101[0,%i), empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW101', 0, end]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  it('inside a variant the span is relative to the whole look', () => {
    expect(diagsOf('hover(foo=abc)')).toStrictEqual([['AW101', 6, 13]]);
  });
});

// ---------------------------------------------------------------------------
// R74, step 2: the family takes `=` but the value is invalid -> AW008
// ---------------------------------------------------------------------------
describe('invalid value in a family that takes `=`: AW008 (R74)', () => {
  it.each<[string, number]>([
    // sintaxe 7.6
    ['w=10rem', 7],
    ['w=-5', 4], // R19
    ['bg=#12', 6],
    ['bg=#e11d4880/50', 15], // R23
    ['bg=#e11d48/30', 13], // R23, scale 0, 25, 50, 75, 100
    ['w=10,5', 6], // R54
    ['w=.5', 4], // R54
    ['bg=red-40', 9], // R18, D118
    // R18: no unit in phase 1
    ['w=10em', 6],
    ['w=10vw', 6],
    ['w=10vh', 6],
    ['w=abc', 5],
    // R22: hex of 3, 6 or 8 digits only
    ['bg=#1234', 8],
    ['bg=#12345', 9],
    ['bg=#1234567', 11],
    ['bg=#123456789', 13],
    // D188 notes on free values
    ['w=10.', 5],
    ['w=1.2.3', 7],
    ['w=5%%', 5],
    ['w=#ggg', 6],
    ['w=#fff', 6], // hex in a size family
    ['pad=#fff', 8], // hex in a size family
    ['bg=#FFF/050', 11], // leading zero in the opacity
    [`w=${'9'.repeat(1000)}`, 1002], // not a finite number
  ])('%s -> AW008[0,%i), empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW008', 0, end]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  // D188: suggestion only in the obvious cases (`10,5` -> `10.5`, `.5` ->
  // `0.5`); `undefined` means "no suggestion".
  it.each<[string, string | undefined]>([
    ['w=10,5', 'w=10.5'],
    ['w=.5', 'w=0.5'],
    ['w=10rem', undefined],
    ['w=abc', undefined],
    ['w=10.', undefined],
    ['w=1.2.3', undefined],
    ['w=#fff', undefined],
    ['bg=red-40', undefined],
  ])('suggestion of %s', (look, suggestion) => {
    expect(resolveLook(look).diagnostics[0]?.suggestion).toBe(suggestion);
  });
});

// ---------------------------------------------------------------------------
// R74, step 3 (the form's own check) and syntax stay as before
// ---------------------------------------------------------------------------
describe('syntax of `family=value` stays AW007 (7.6)', () => {
  it.each<[string, number]>([
    ['w=', 2],
    ['=50', 3],
  ])('%s -> AW007[0,%i), empty IR', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW007', 0, end]]);
  });
});

// ---------------------------------------------------------------------------
// R42, R50: several items and variants
// ---------------------------------------------------------------------------
describe('several items and variants (R42, R50, D188)', () => {
  it('foo w=10rem bar: one diagnostic each, in order', () => {
    const result = resolveLook('foo w=10rem bar');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf('foo w=10rem bar')).toStrictEqual([
      ['AW101', 0, 3],
      ['AW008', 4, 11],
      ['AW101', 12, 15],
    ]);
  });

  it('pad-4 hover(w=10rem pad-2) row keeps the valid items', () => {
    const look = 'pad-4 hover(w=10rem pad-2) row';
    const expected: StyleLayer[] = [
      { when: [], declarations: { ...PAD(16), flexDirection: 'row' } },
      { when: HOVER, declarations: PAD(8) },
    ];
    expect(layersOf(look)).toStrictEqual([...expected].sort(byJson));
    expect(diagsOf(look)).toStrictEqual([['AW008', 12, 19]]);
  });

  it('hover(align=left): only the inner error, no layer', () => {
    const result = resolveLook('hover(align=left)');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf('hover(align=left)')).toStrictEqual([['AW009', 6, 16]]);
  });

  it('a bad free item does not stop the next valid one', () => {
    const result = resolveLook('align=left w=137');
    expect(result.style.layers).toStrictEqual([
      { when: [], declarations: { width: 137 } },
    ]);
    expect(diagsOf('align=left w=137')).toStrictEqual([['AW009', 0, 10]]);
  });
});

// ---------------------------------------------------------------------------
// R76 (D200): a variant discarded as a whole reports only itself
// ---------------------------------------------------------------------------
describe('discarded variant: only its own diagnostic (R76, D200)', () => {
  it.each<[string, Diag]>([
    ['hoover(w=10rem)', ['AW004', 0, 15]], // R76 example
    ['dark(light(w=10rem))', ['AW202', 5, 19]], // R76 example
    ['hoover(w=)', ['AW004', 0, 10]], // AW007 inside does not come out
    ['hoover(dark())', ['AW004', 0, 14]], // AW003 inside does not come out
    ['dark(light(hover:x))', ['AW202', 5, 19]], // AW006 inside does not come out
    ['hoover(foo=abc)', ['AW004', 0, 15]], // AW101 inside does not come out
    ['hoover(align=left)', ['AW004', 0, 18]], // AW009 inside does not come out
  ])('%s', (look, diag) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([diag]);
  });

  // D188: the empty variant is the one with the error, so only its AW003
  // comes out (same as `dark(hover())`). R76 is about the items INSIDE a
  // discarded variant, and there is none here.
  it('dark(light()) -> only AW003[5,12)', () => {
    expect(resolveLook('dark(light())').style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf('dark(light())')).toStrictEqual([['AW003', 5, 12]]);
  });

  it('the rest of the look is still evaluated', () => {
    expect(diagsOf('hoover(w=10rem) w=10rem')).toStrictEqual([
      ['AW004', 0, 15],
      ['AW008', 16, 23],
    ]);
  });

  it('a discarded variant inside a valid one reports only itself', () => {
    expect(diagsOf('hover(hoover(w=10rem))')).toStrictEqual([['AW004', 6, 21]]);
    expect(resolveLook('hover(hoover(w=10rem))').style).toStrictEqual(
      EMPTY_STYLE,
    );
  });

  it('the valid items beside a discarded variant stay', () => {
    const result = resolveLook('hoover(w=10rem) pad-2');
    expect(result.style.layers).toStrictEqual([
      { when: [], declarations: PAD(8) },
    ]);
    expect(diagsOf('hoover(w=10rem) pad-2')).toStrictEqual([['AW004', 0, 15]]);
  });
});

// ---------------------------------------------------------------------------
// Syntax errors inside a kept variant still come out (R50, D188, R76)
// ---------------------------------------------------------------------------
describe('syntax error inside a kept variant (R50, D188)', () => {
  it('hover(w= pad-2): AW007[6,8), the rest stays', () => {
    const look = 'hover(w= pad-2)';
    expect(resolveLook(look).style.layers).toStrictEqual([
      { when: HOVER, declarations: PAD(8) },
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW007', 6, 8]]);
  });

  it('dark(hover:bg-raised pad-2): AW006[5,20) with the variant form', () => {
    const look = 'dark(hover:bg-raised pad-2)';
    expect(resolveLook(look).style.layers).toStrictEqual([
      { when: DARK, declarations: PAD(8) },
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW006', 5, 20]]);
    expect(resolveLook(look).diagnostics[0]?.suggestion).toBe(
      'hover(bg-raised)',
    );
  });

  it('dark(hover()): only the inner AW003[5,12) (D188)', () => {
    const result = resolveLook('dark(hover())');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf('dark(hover())')).toStrictEqual([['AW003', 5, 12]]);
  });

  it('dark(hover(a)b): AW010[13,14) comes out with the kept variant', () => {
    const found = resolveLook('dark(hover(a)b)').diagnostics.filter(
      (d) => d.code === 'AW010',
    );
    expect(found.map((d) => [d.position.start, d.position.end])).toStrictEqual([
      [13, 14],
    ]);
  });
});

// ---------------------------------------------------------------------------
// Valid values keep the same IR (sintaxe 7.2, tema.md / funcionamento-interno)
// ---------------------------------------------------------------------------
describe('valid free values keep resolving (R17, R18, R22, R23, R54, 7.2)', () => {
  it.each<[string, Record<string, unknown>]>([
    ['w=137', { width: 137 }],
    ['w=50%', { width: { unit: 'percent', value: 50 } }],
    ['w=10.5', { width: 10.5 }],
    ['w=0.5', { width: 0.5 }], // R54
    ['leading=1.4', { lineHeight: { unit: 'ratio', value: 1.4 } }],
    ['pad=10', PAD(10)],
    ['pad-x=10', { paddingLeft: 10, paddingRight: 10 }],
    ['gap-x=6', { columnGap: 6 }],
    [
      'border=3',
      {
        borderTopWidth: 3,
        borderRightWidth: 3,
        borderBottomWidth: 3,
        borderLeftWidth: 3,
      },
    ],
    ['margin-top=-8', { marginTop: -8 }], // R19
    ['bg=#e11d48', { backgroundColor: solid('#E11D48') }],
    ['bg=#E11D48', { backgroundColor: solid('#E11D48') }], // D127
    ['bg=#e11d48/50', { backgroundColor: solid('#E11D48', 0.5) }],
    ['bg=#fff', { backgroundColor: solid('#FFFFFF') }],
    ['bg=#e11d4880', { backgroundColor: solid('#E11D48', 128 / 255) }],
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: { layers: [{ when: [], declarations }] },
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });

  it('dark(bg=#e11d48) -> [dark] bg=hex(#e11d48)', () => {
    expect(resolveLook('dark(bg=#e11d48)')).toStrictEqual({
      style: {
        layers: [
          {
            when: DARK,
            declarations: { backgroundColor: solid('#E11D48') },
          },
        ],
      },
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

// ---------------------------------------------------------------------------
// Trying to break it (R47)
// ---------------------------------------------------------------------------
describe('trying to break it: never throws', () => {
  it.each([
    'a=b=c',
    '==',
    'w==5',
    'w=%',
    'w=-',
    'w=#',
    'w=#/',
    'bg=#e11d48/',
    'bg=#e11d48//50',
    '__proto__=1',
    'constructor=#fff',
    'hasOwnProperty=x',
    'toString=1',
    'hover(w=10rem',
    'w=10rem)',
    'align=left)',
  ])('%j', (look) => {
    expect(() => resolveLook(look)).not.toThrow();
    for (const d of resolveLook(look).diagnostics) {
      expect(d.position.start).toBeGreaterThanOrEqual(0);
      expect(d.position.end).toBeLessThanOrEqual(look.length);
    }
  });

  it('`=` in a prototype-named family is an unknown family (AW101)', () => {
    expect(diagsOf('__proto__=1')).toStrictEqual([['AW101', 0, 11]]);
    expect(diagsOf('constructor=#fff')).toStrictEqual([['AW101', 0, 16]]);
  });
});
