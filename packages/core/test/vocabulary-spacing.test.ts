import { describe, expect, it } from 'vitest';
import { defaultTheme, resolveLook } from '../src';
import { parseLook } from '../src/parser/parse-look.js';
import { resolveItems } from '../src/resolve/resolve-items.js';
import { vocabulary } from '../src/vocabulary/index.js';

// Golden tests of the spacing vocabulary (task 023): pad, margin, gap.
// Expected values are written by hand from docs/specs/sintaxe.md (R17 to R21,
// R31 to R33, R54, R60, sections 5.2, 5.3, 7.1, 7.2, 7.6) and
// docs/specs/funcionamento-interno.md (R12, R29, section 5.7), translating the
// abstract notation (pad.top=16) to the IR (paddingTop: 16). Conflict rules
// (task 029) and variants (task 028) are out of scope here.

type Declarations = Record<string, unknown>;
type Diag = readonly [code: string, start: number, end: number];

/** Merge of the declarations of every always-on layer. */
function declarationsOf(look: string): Declarations {
  const { style } = resolveLook(look);
  for (const layer of style.layers) {
    expect(layer.when).toStrictEqual([]);
  }
  return Object.assign({}, ...style.layers.map((l) => l.declarations));
}

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

const all = (v: unknown, prefix: 'padding' | 'margin') => ({
  [`${prefix}Top`]: v,
  [`${prefix}Right`]: v,
  [`${prefix}Bottom`]: v,
  [`${prefix}Left`]: v,
});

const percent = (value: number) => ({ unit: 'percent', value });

// sintaxe 5.3 (spacing scale 0..16, steps of 4, D43) and R12 (explicit sides)
describe('pad on the scale (7.1, R12)', () => {
  it.each<[string, Declarations]>([
    ['pad-4', all(16, 'padding')],
    ['pad-0', all(0, 'padding')],
    ['pad-1', all(4, 'padding')],
    ['pad-16', all(64, 'padding')],
    ['pad-x-4', { paddingLeft: 16, paddingRight: 16 }],
    ['pad-y-2', { paddingTop: 8, paddingBottom: 8 }],
    ['pad-top-2', { paddingTop: 8 }],
    ['pad-bottom-3', { paddingBottom: 12 }],
    ['pad-left-0', { paddingLeft: 0 }],
    ['pad-right-16', { paddingRight: 64 }],
  ])('%s', (look, expected) => {
    expect(declarationsOf(look)).toStrictEqual(expected);
    expect(diagsOf(look)).toStrictEqual([]);
  });

  it.each(Array.from({ length: 17 }, (_, n) => n))(
    'pad-%i is N x 4 on the four sides',
    (n) => {
      expect(declarationsOf(`pad-${n}`)).toStrictEqual(all(n * 4, 'padding'));
      expect(diagsOf(`pad-${n}`)).toStrictEqual([]);
    },
  );
});

describe('margin on the scale (5.3, R12)', () => {
  it.each<[string, Declarations]>([
    ['margin-4', all(16, 'margin')],
    ['margin-0', all(0, 'margin')],
    ['margin-16', all(64, 'margin')],
    ['margin-x-4', { marginLeft: 16, marginRight: 16 }],
    ['margin-y-2', { marginTop: 8, marginBottom: 8 }],
    ['margin-left-4', { marginLeft: 16 }],
    ['margin-right-1', { marginRight: 4 }],
    ['margin-top-2', { marginTop: 8 }],
    ['margin-bottom-5', { marginBottom: 20 }],
  ])('%s', (look, expected) => {
    expect(declarationsOf(look)).toStrictEqual(expected);
    expect(diagsOf(look)).toStrictEqual([]);
  });
});

// R33, 7.1, funcionamento-interno 5.7
describe('margin auto in every form (R33)', () => {
  it.each<[string, Declarations]>([
    ['margin-auto', all('auto', 'margin')],
    ['margin-x-auto', { marginLeft: 'auto', marginRight: 'auto' }],
    ['margin-y-auto', { marginTop: 'auto', marginBottom: 'auto' }],
    ['margin-top-auto', { marginTop: 'auto' }],
    ['margin-bottom-auto', { marginBottom: 'auto' }],
    ['margin-left-auto', { marginLeft: 'auto' }],
    ['margin-right-auto', { marginRight: 'auto' }],
  ])('%s', (look, expected) => {
    expect(declarationsOf(look)).toStrictEqual(expected);
    expect(diagsOf(look)).toStrictEqual([]);
  });
});

// R60, 7.1, funcionamento-interno 5.7 (R29): gap is screen-relative
describe('gap (R60, R29)', () => {
  it.each<[string, Declarations]>([
    ['gap-4', { rowGap: 16, columnGap: 16 }],
    ['gap-0', { rowGap: 0, columnGap: 0 }],
    ['gap-16', { rowGap: 64, columnGap: 64 }],
    ['gap-x-4', { columnGap: 16 }],
    ['gap-y-2', { rowGap: 8 }],
    ['gap-x-0', { columnGap: 0 }],
    ['gap-y-16', { rowGap: 64 }],
  ])('%s', (look, expected) => {
    expect(declarationsOf(look)).toStrictEqual(expected);
    expect(diagsOf(look)).toStrictEqual([]);
  });
});

// R17, R18, R54, 7.2, 5.7
describe('free value with = (R17, R18, R54)', () => {
  it.each<[string, Declarations]>([
    ['pad=10', all(10, 'padding')],
    ['pad-x=10', { paddingLeft: 10, paddingRight: 10 }],
    ['pad-y=10', { paddingTop: 10, paddingBottom: 10 }],
    ['pad-top=10', { paddingTop: 10 }],
    ['pad-left=10', { paddingLeft: 10 }],
    ['pad=0', all(0, 'padding')],
    ['pad=10.5', all(10.5, 'padding')],
    ['pad=0.5', all(0.5, 'padding')],
    ['pad=50%', all(percent(50), 'padding')],
    ['pad-x=10.5', { paddingLeft: 10.5, paddingRight: 10.5 }],
    ['pad-bottom=25%', { paddingBottom: percent(25) }],
    ['pad=100', all(100, 'padding')],
    ['margin=10', all(10, 'margin')],
    ['margin-x=10', { marginLeft: 10, marginRight: 10 }],
    ['margin-y=10', { marginTop: 10, marginBottom: 10 }],
    ['margin-right=10', { marginRight: 10 }],
    ['margin=50%', all(percent(50), 'margin')],
    ['margin=10.5', all(10.5, 'margin')],
    ['gap=6', { rowGap: 6, columnGap: 6 }],
    ['gap-x=6', { columnGap: 6 }],
    ['gap-y=6', { rowGap: 6 }],
    ['gap-x=10.5', { columnGap: 10.5 }],
    ['gap-y=50%', { rowGap: percent(50) }],
    ['gap=10%', { rowGap: percent(10), columnGap: percent(10) }],
  ])('%s', (look, expected) => {
    expect(declarationsOf(look)).toStrictEqual(expected);
    expect(diagsOf(look)).toStrictEqual([]);
  });
});

// R19, R20, D89: negative only as free value, only in margin
describe('negative margin by free value (R19)', () => {
  it.each<[string, Declarations]>([
    ['margin-top=-8', { marginTop: -8 }],
    ['margin-left=-4', { marginLeft: -4 }],
    ['margin-x=-4', { marginLeft: -4, marginRight: -4 }],
    ['margin-y=-4', { marginTop: -4, marginBottom: -4 }],
    ['margin=-4', all(-4, 'margin')],
    ['margin-top=-8.5', { marginTop: -8.5 }],
  ])('%s', (look, expected) => {
    expect(declarationsOf(look)).toStrictEqual(expected);
    expect(diagsOf(look)).toStrictEqual([]);
  });
});

// R12: the IR never has axis shorthands, only explicit sides
describe('IR has only explicit sides (R12)', () => {
  const forbidden = [
    'padding',
    'paddingHorizontal',
    'paddingVertical',
    'margin',
    'marginHorizontal',
    'marginVertical',
    'gap',
  ];
  it.each([
    'pad-4',
    'pad-x-4',
    'pad-y-2',
    'pad=10',
    'margin-4',
    'margin-x-auto',
    'margin-auto',
    'margin=-4',
    'gap-4',
    'gap-x-4',
    'gap=6',
  ])('%s has no shorthand key', (look) => {
    const keys = Object.keys(declarationsOf(look));
    for (const key of forbidden) {
      expect(keys).not.toContain(key);
    }
  });
});

describe('several spacing classes together', () => {
  it('different properties do not interfere', () => {
    expect(declarationsOf('pad-4 margin-x-auto gap-y-2')).toStrictEqual({
      ...all(16, 'padding'),
      marginLeft: 'auto',
      marginRight: 'auto',
      rowGap: 8,
    });
  });

  it('extra spaces and tabs between items are ignored (R3)', () => {
    expect(declarationsOf('  pad-x-4 \t margin-top-2\n')).toStrictEqual({
      paddingLeft: 16,
      paddingRight: 16,
      marginTop: 8,
    });
  });

  it('is deterministic (R6)', () => {
    expect(resolveLook('pad-4 gap-x=6 margin-top=-8')).toStrictEqual(
      resolveLook('pad-4 gap-x=6 margin-top=-8'),
    );
  });
});

// Task 023 acceptance: values come from the theme scale, no magic number
describe('values come from the theme (tema.md R13)', () => {
  // The default theme types its scale with literals; the cast only lets the
  // test feed a different scale value.
  const custom = {
    ...defaultTheme,
    spacing: { ...defaultTheme.spacing, '4': 20 },
  } as unknown as typeof defaultTheme;

  it('pad-4, margin-4 and gap-4 follow the theme scale', () => {
    expect(declarationsOf('pad-4')).toStrictEqual(all(16, 'padding'));
    expect(
      resolveLook('pad-4', custom).style.layers[0]?.declarations,
    ).toStrictEqual(all(20, 'padding'));
    expect(
      resolveLook('margin-x-4', custom).style.layers[0]?.declarations,
    ).toStrictEqual({
      marginLeft: 20,
      marginRight: 20,
    });
    expect(
      resolveLook('gap-4', custom).style.layers[0]?.declarations,
    ).toStrictEqual({
      rowGap: 20,
      columnGap: 20,
    });
  });

  it('free value ignores the theme scale', () => {
    expect(
      resolveLook('pad=4', custom).style.layers[0]?.declarations,
    ).toStrictEqual(all(4, 'padding'));
  });
});

const EMPTY_STYLE = { layers: [] };

// sintaxe 6, 7.6, R71 (D193): suggestion is the same class with the nearest
// scale value (16)
describe('errors: value outside the scale (AW103, R71)', () => {
  it.each<[string, Diag[], string]>([
    ['pad-17', [['AW103', 0, 6]], 'pad-16'],
    ['pad-x-17', [['AW103', 0, 8]], 'pad-x-16'],
    ['pad-x-20', [['AW103', 0, 8]], 'pad-x-16'],
    ['pad-top-17', [['AW103', 0, 10]], 'pad-top-16'],
    ['margin-17', [['AW103', 0, 9]], 'margin-16'],
    ['margin-y-20', [['AW103', 0, 11]], 'margin-y-16'],
    ['gap-17', [['AW103', 0, 6]], 'gap-16'],
    ['gap-x-17', [['AW103', 0, 8]], 'gap-x-16'],
    ['gap-y-100', [['AW103', 0, 9]], 'gap-y-16'],
    ['  pad-17', [['AW103', 2, 8]], 'pad-16'],
  ])('%s', (look, expected, suggestion) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual(expected);
    expect(result.diagnostics[0]?.severity).toBe('error');
    expect(result.diagnostics[0]?.suggestion).toBe(suggestion);
  });
});

// R72 (D194): AW103 only for integers without leading zero; a badly written
// suffix is an unknown class
describe('errors: badly written suffix is AW101 (R72)', () => {
  it.each<[string, Diag[]]>([
    ['pad-017', [['AW101', 0, 7]]],
    ['pad-00', [['AW101', 0, 6]]],
    ['pad-04', [['AW101', 0, 6]]],
    ['margin-007', [['AW101', 0, 10]]],
    ['gap-x-01', [['AW101', 0, 8]]],
    ['pad-1.5', [['AW101', 0, 7]]],
    ['pad-x-4.5', [['AW101', 0, 9]]],
  ])('%s', (look, expected) => {
    expect(resolveLook(look).style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual(expected);
  });
});

describe('errors: negative margin on the scale (AW104, R20)', () => {
  it('margin-top--8 gives AW104[0,13) suggesting margin-top=-8', () => {
    const result = resolveLook('margin-top--8');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.diagnostics).toHaveLength(1);
    const [d] = result.diagnostics;
    expect(d?.code).toBe('AW104');
    expect(d?.severity).toBe('error');
    expect(d?.position).toStrictEqual({ start: 0, end: 13 });
    expect(d?.suggestion).toBe('margin-top=-8');
  });

  it.each<[string, string, number]>([
    ['margin--8', 'margin=-8', 9],
    ['margin-x--4', 'margin-x=-4', 11],
    ['margin-left--16', 'margin-left=-16', 15],
  ])('%s suggests %s', (look, suggestion, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(
      result.diagnostics.map((d) => [d.code, d.position.start, d.position.end]),
    ).toStrictEqual([['AW104', 0, end]]);
    expect(result.diagnostics[0]?.suggestion).toBe(suggestion);
  });
});

describe('errors: negative free value outside margin (AW008, R19)', () => {
  it.each<[string, Diag[]]>([
    ['pad=-4', [['AW008', 0, 6]]],
    ['pad-x=-4', [['AW008', 0, 8]]],
    ['pad-top=-4', [['AW008', 0, 10]]],
    ['gap=-4', [['AW008', 0, 6]]],
    ['gap-x=-4', [['AW008', 0, 8]]],
    ['gap-y=-4', [['AW008', 0, 8]]],
  ])('%s', (look, expected) => {
    expect(resolveLook(look).style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual(expected);
  });
});

// R18, R54, sintaxe 6 AW007 and AW008
describe('errors: malformed or invalid free value', () => {
  it.each<[string, Diag[]]>([
    ['pad=', [['AW007', 0, 4]]],
    ['pad-x=', [['AW007', 0, 6]]],
    ['margin=', [['AW007', 0, 7]]],
    ['gap-y=', [['AW007', 0, 6]]],
    ['=10', [['AW007', 0, 3]]],
    ['pad=10rem', [['AW008', 0, 9]]],
    ['pad-x=2em', [['AW008', 0, 9]]],
    ['margin=5vw', [['AW008', 0, 10]]],
    ['gap=5vh', [['AW008', 0, 7]]],
    ['pad=abc', [['AW008', 0, 7]]],
    ['pad=10,5', [['AW008', 0, 8]]],
    ['pad=.5', [['AW008', 0, 6]]],
    ['gap-x=.5', [['AW008', 0, 8]]],
  ])('%s', (look, expected) => {
    expect(resolveLook(look).style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual(expected);
  });
});

// R2, R32, D127, sintaxe 7.6
describe('errors: unknown class (AW101)', () => {
  it('padd-4 gives AW101[0,6) suggesting pad-4', () => {
    const result = resolveLook('padd-4');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf('padd-4')).toStrictEqual([['AW101', 0, 6]]);
    expect(result.diagnostics[0]?.suggestion).toBe('pad-4');
  });

  it('Pad-4 gives AW101[0,5) suggesting pad-4 (R2)', () => {
    const result = resolveLook('Pad-4');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf('Pad-4')).toStrictEqual([['AW101', 0, 5]]);
    expect(result.diagnostics[0]?.suggestion).toBe('pad-4');
  });

  it.each<[string, Diag[]]>([
    ['pad-start-2', [['AW101', 0, 11]]],
    ['pad-end-2', [['AW101', 0, 9]]],
    ['margin-start-2', [['AW101', 0, 14]]],
    ['margin-end-auto', [['AW101', 0, 15]]],
    ['pad_4', [['AW101', 0, 5]]],
    ['gap-top-2', [['AW101', 0, 9]]],
    ['gap-left-2', [['AW101', 0, 10]]],
  ])('%s', (look, expected) => {
    expect(resolveLook(look).style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual(expected);
  });
});

// R47: only the bad token is discarded, the rest of the look still applies
describe('invalid input does not zero the style (R47)', () => {
  it('keeps the valid items around a bad one', () => {
    const result = resolveLook('pad-4 pad-17 margin-top-2');
    expect(declarationsOf('pad-4 pad-17 margin-top-2')).toStrictEqual({
      ...all(16, 'padding'),
      marginTop: 8,
    });
    expect(diagsOf('pad-4 pad-17 margin-top-2')).toStrictEqual([
      ['AW103', 6, 12],
    ]);
    expect(result.diagnostics).toHaveLength(1);
  });

  it('diagnostics come ordered by position (R49)', () => {
    expect(diagsOf('margin-top--8 pad=-4 gap-17')).toStrictEqual([
      ['AW104', 0, 13],
      ['AW008', 14, 20],
      ['AW103', 21, 27],
    ]);
  });

  it.each([
    'pad-',
    'pad',
    'pad--',
    'pad-x-',
    'margin-',
    'margin-top-',
    'gap-',
    'gap-x',
    'pad-=',
    'pad==4',
    'margin-x-auto-',
    'pad-4-',
    'pad-4pad-4',
    'pad=10=10',
  ])('%j never throws', (look) => {
    expect(() => resolveLook(look)).not.toThrow();
    expect(resolveLook(look).style.layers.length).toBeGreaterThanOrEqual(0);
  });
});

// sintaxe 5.9 (specificity levels and the free-value note) and 5.10 (abstract
// property names). Observed through resolveItems, before the conflict rule.
describe('specificity and abstract properties (5.9, 5.10)', () => {
  const PAD = ['pad.top', 'pad.right', 'pad.bottom', 'pad.left'];
  const MARGIN = ['margin.top', 'margin.right', 'margin.bottom', 'margin.left'];

  it.each<[string, number, string[]]>([
    ['pad-4', 1, PAD],
    ['pad-0', 1, PAD],
    ['pad-x-2', 2, ['pad.left', 'pad.right']],
    ['pad-y-2', 2, ['pad.top', 'pad.bottom']],
    ['pad-top-2', 3, ['pad.top']],
    ['pad-bottom-2', 3, ['pad.bottom']],
    ['pad-left-2', 3, ['pad.left']],
    ['pad-right-2', 3, ['pad.right']],
    ['margin-4', 1, MARGIN],
    ['margin-auto', 1, MARGIN],
    ['margin-x-4', 2, ['margin.left', 'margin.right']],
    ['margin-x-auto', 2, ['margin.left', 'margin.right']],
    ['margin-y-auto', 2, ['margin.top', 'margin.bottom']],
    ['margin-top-2', 3, ['margin.top']],
    ['margin-left-auto', 3, ['margin.left']],
    ['gap-4', 1, ['gap.x', 'gap.y']],
    ['gap-x-2', 2, ['gap.x']],
    ['gap-y-2', 2, ['gap.y']],
    // note of 5.9: free value has the specificity of the family form
    ['pad=10', 1, PAD],
    ['pad-x=10', 2, ['pad.left', 'pad.right']],
    ['pad-y=10', 2, ['pad.top', 'pad.bottom']],
    ['pad-top=10', 3, ['pad.top']],
    ['margin=10', 1, MARGIN],
    ['margin-x=10', 2, ['margin.left', 'margin.right']],
    ['margin-top=-8', 3, ['margin.top']],
    ['gap=6', 1, ['gap.x', 'gap.y']],
    ['gap-x=6', 2, ['gap.x']],
    ['gap-y=6', 2, ['gap.y']],
  ])('%s is level %i with %j', (look, level, properties) => {
    const { classes, diagnostics } = resolveItems(
      parseLook(look).items,
      defaultTheme,
      vocabulary,
    );
    expect(diagnostics).toStrictEqual([]);
    expect(classes).toHaveLength(1);
    expect(classes[0]?.specificity).toBe(level);
    expect(
      classes[0]?.declarations.map((d) => d.property).sort(),
    ).toStrictEqual([...properties].sort());
  });
});
