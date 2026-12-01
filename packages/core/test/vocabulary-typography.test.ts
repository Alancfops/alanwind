import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the typography vocabulary (task 026). Expected values are
// written by hand from the specs:
// - docs/specs/funcionamento-interno.md: R27, R33, R36, R48, sections 5.6, 5.7
// - docs/specs/sintaxe.md: R21, R54, sections 5.7, 5.9, 7.1, 7.2, 7.6, 9
// Only typography classes are used, so the tests do not depend on other
// families. Conflicts between classes (`lines-2 lines-3`, `upper lower`) and
// variants are out of scope (tasks 029 and 028).

type Diag = readonly [code: string, start: number, end: number];

const EMPTY_STYLE = { layers: [] } as const;
const EMPTY_PROPS = { layers: [] } as const;

function styleOf(declarations: Record<string, unknown>) {
  return { layers: [{ when: [], declarations }] };
}

function propsOf(declarations: Record<string, unknown>) {
  return { layers: [{ when: [], declarations }] };
}

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

const ratio = (value: number) => ({ unit: 'ratio', value });

describe('type-* scale (sintaxe 5.7, tema.md; funcionamento-interno R29)', () => {
  it.each<[string, number]>([
    ['type-xs', 12],
    ['type-sm', 14],
    ['type-base', 16],
    ['type-lg', 18],
    ['type-xl', 20],
    ['type-2xl', 24],
    ['type-3xl', 30],
  ])('%s -> fontSize %d', (look, fontSize) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf({ fontSize }),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

describe('type=V free value (D49, sintaxe R21, R54)', () => {
  it.each<[string, number]>([
    ['type=20', 20],
    ['type=13', 13],
    ['type=10.5', 10.5],
  ])('%s -> fontSize %d', (look, fontSize) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf({ fontSize }),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

describe('weight-* (R36: 400, 500, 700)', () => {
  it.each<[string, number]>([
    ['weight-regular', 400],
    ['weight-medium', 500],
    ['weight-bold', 700],
  ])('%s -> fontWeight %d', (look, fontWeight) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf({ fontWeight }),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

describe('leading-* as Ratio (R33; tema.md: 1.25, 1.5, 1.75)', () => {
  it.each<[string, number]>([
    ['leading-tight', 1.25],
    ['leading-normal', 1.5],
    ['leading-loose', 1.75],
    ['leading=1.4', 1.4], // sintaxe 7.2, R54
    ['leading=2', 2],
    ['leading=0.5', 0.5],
  ])('%s -> lineHeight ratio %d', (look, value) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf({ lineHeight: ratio(value) }),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });

  // R33: the ratio is NOT multiplied by the type-* size.
  it.each<[string, number, number]>([
    ['type-lg leading-normal', 18, 1.5], // funcionamento-interno 5.7
    ['type-3xl leading-loose', 30, 1.75],
    ['type-xs leading-tight', 12, 1.25],
    ['leading-loose type-xs', 12, 1.75],
    ['type=20 leading=1.4', 20, 1.4],
  ])('%s keeps fontSize %d and ratio %d independent', (look, size, value) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf({ fontSize: size, lineHeight: ratio(value) }),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

describe('align, font, italic, underline, upper, lower (R48, 5.7)', () => {
  it.each<[string, Record<string, unknown>]>([
    ['align-left', { textAlign: 'left' }],
    ['align-center', { textAlign: 'center' }],
    ['align-right', { textAlign: 'right' }],
    ['font-sans', { fontFamily: 'sans' }],
    ['font-serif', { fontFamily: 'serif' }],
    ['font-mono', { fontFamily: 'mono' }], // funcionamento-interno 5.7
    ['italic', { fontStyle: 'italic' }],
    ['underline', { textDecorationLine: 'underline' }],
    ['upper', { textTransform: 'uppercase' }],
    ['lower', { textTransform: 'lowercase' }],
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf(declarations),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });
});

describe('several typography classes in one layer', () => {
  it.each<[string, Record<string, unknown>]>([
    // funcionamento-interno 5.7
    ['weight-bold upper', { fontWeight: 700, textTransform: 'uppercase' }],
    ['upper weight-bold', { fontWeight: 700, textTransform: 'uppercase' }],
    [
      'type-lg weight-medium align-center font-serif',
      {
        fontSize: 18,
        fontWeight: 500,
        textAlign: 'center',
        fontFamily: 'serif',
      },
    ],
    [
      'italic underline lower',
      {
        fontStyle: 'italic',
        textDecorationLine: 'underline',
        textTransform: 'lowercase',
      },
    ],
    // different properties of the same family never conflict
    [
      'italic underline',
      { fontStyle: 'italic', textDecorationLine: 'underline' },
    ],
  ])('%s', (look, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: styleOf(declarations),
      props: EMPTY_PROPS,
      diagnostics: [],
    });
  });

  it('is independent of the order of writing', () => {
    expect(resolveLook('type-sm weight-bold italic')).toStrictEqual(
      resolveLook('italic weight-bold type-sm'),
    );
  });
});

describe('lines-N goes to props, never to style (R27, D144)', () => {
  it.each<[string, number]>([
    ['lines-1', 1],
    ['lines-2', 2], // funcionamento-interno 5.6, sintaxe 7.1
    ['lines-3', 3],
    ['lines-10', 10],
    ['lines-100', 100],
  ])('%s -> numberOfLines %d', (look, numberOfLines) => {
    expect(resolveLook(look)).toStrictEqual({
      style: EMPTY_STYLE,
      props: propsOf({ numberOfLines }),
      diagnostics: [],
    });
  });

  // funcionamento-interno 5.6
  it('type-sm lines-2 splits into one style layer and one props layer', () => {
    expect(resolveLook('type-sm lines-2')).toStrictEqual({
      style: styleOf({ fontSize: 14 }),
      props: propsOf({ numberOfLines: 2 }),
      diagnostics: [],
    });
  });

  it('never leaks numberOfLines into style, nor style props into props', () => {
    const { style, props } = resolveLook(
      'type-lg weight-bold leading-tight lines-2 upper',
    );
    expect(JSON.stringify(style)).not.toContain('numberOfLines');
    expect(JSON.stringify(props)).not.toContain('fontSize');
    expect(props).toStrictEqual(propsOf({ numberOfLines: 2 }));
    expect(style).toStrictEqual(
      styleOf({
        fontSize: 18,
        fontWeight: 700,
        lineHeight: ratio(1.25),
        textTransform: 'uppercase',
      }),
    );
  });

  it('writes numberOfLines as an integer number', () => {
    const { props } = resolveLook('lines-2');
    const value = props.layers[0]?.declarations.numberOfLines;
    expect(typeof value).toBe('number');
    expect(Number.isInteger(value)).toBe(true);
  });
});

describe('lines-0 and values outside the scale: AW103 (R67, D144)', () => {
  it('lines-0 -> AW103[0,7), nothing in props, nothing in style', () => {
    const result = resolveLook('lines-0');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf('lines-0')).toStrictEqual([['AW103', 0, 7]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  it('type-4xl -> AW103[0,8), declaration dropped', () => {
    const result = resolveLook('type-4xl');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf('type-4xl')).toStrictEqual([['AW103', 0, 8]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  it('drops only the bad fragment and resolves the rest (R42)', () => {
    const result = resolveLook('weight-bold type-4xl italic');
    expect(result.style).toStrictEqual(
      styleOf({ fontWeight: 700, fontStyle: 'italic' }),
    );
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf('weight-bold type-4xl italic')).toStrictEqual([
      ['AW103', 12, 20],
    ]);
  });

  it('keeps a valid lines-N next to an invalid one-off', () => {
    const result = resolveLook('lines-0 type-sm lines-2');
    // The second lines-N is not a conflict with the discarded lines-0.
    expect(result.style).toStrictEqual(styleOf({ fontSize: 14 }));
    expect(result.props).toStrictEqual(propsOf({ numberOfLines: 2 }));
    expect(diagsOf('lines-0 type-sm lines-2')).toStrictEqual([['AW103', 0, 7]]);
  });

  it('orders diagnostics by position (sintaxe R49)', () => {
    expect(diagsOf('lines-0 type-4xl')).toStrictEqual([
      ['AW103', 0, 7],
      ['AW103', 8, 16],
    ]);
    expect(diagsOf('type-4xl lines-0')).toStrictEqual([
      ['AW103', 0, 8],
      ['AW103', 9, 16],
    ]);
  });

  it('positions refer to the original string with extra spaces (R38)', () => {
    expect(diagsOf('  type-4xl   lines-0 ')).toStrictEqual([
      ['AW103', 2, 10],
      ['AW103', 13, 20],
    ]);
  });
});

describe('= in a family without free value: AW009 (sintaxe R21, 7.6)', () => {
  it('weight=600 -> AW009[0,10), nothing resolved', () => {
    const result = resolveLook('weight=600');
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf('weight=600')).toStrictEqual([['AW009', 0, 10]]);
    expect(result.diagnostics[0]?.severity).toBe('error');
    // sintaxe R70 (D192): AW009 carries no suggestion in phase 1.
    expect(result.diagnostics[0]?.suggestion).toBeUndefined();
  });

  // R74 (D197): the family is checked before the value, so any value in a
  // family without `=` is AW009, numeric or not (task 036).
  it.each<[string, number]>([
    ['align=left', 10], // R74
    ['font=mono', 9], // R74
    ['align=5', 7],
    ['font=3', 6],
    ['lines=2', 7],
  ])('%s -> AW009[0,%d)', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW009', 0, end]]);
  });

  it('keeps the rest of the look (R42)', () => {
    const result = resolveLook('italic weight=600 type-sm');
    expect(result.style).toStrictEqual(
      styleOf({ fontStyle: 'italic', fontSize: 14 }),
    );
    expect(diagsOf('italic weight=600 type-sm')).toStrictEqual([
      ['AW009', 7, 17],
    ]);
  });
});

describe('AW103 only for well-formed out-of-scale values (R72, R73)', () => {
  it.each<[string, number]>([
    ['type-4xl', 8],
    ['type-5xl', 8],
  ])('%s -> AW103[0,%d)', (look, end) => {
    expect(resolveLook(look).style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual([['AW103', 0, end]]);
  });

  // R72: leading zero or decimal in lines-N is a malformed suffix -> AW101.
  it.each<[string, number]>([
    ['lines-01', 8],
    ['lines-007', 9],
    ['lines-1.5', 9],
  ])('%s -> AW101[0,%d), nothing resolved', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual([['AW101', 0, end]]);
  });

  // R73: any other type-* suffix, and an empty one, is AW101.
  it.each<[string, number]>([
    ['type-lgg', 8],
    ['type-huge', 9],
    ['type-', 5],
  ])('%s -> AW101[0,%d), nothing resolved', (look, end) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual([['AW101', 0, end]]);
  });

  it('type-lgg suggests type-lg (R73, R51)', () => {
    expect(resolveLook('type-lgg').diagnostics[0]?.suggestion).toBe('type-lg');
  });

  // R51: edit distance <= 2 to a valid class.
  it.each<[string]>([['line-2'], ['lines2']])(
    '%s -> AW101 suggesting lines-2',
    (look) => {
      const result = resolveLook(look);
      expect(result.props).toStrictEqual(EMPTY_PROPS);
      expect(diagsOf(look)).toStrictEqual([['AW101', 0, look.length]]);
      expect(result.diagnostics[0]?.suggestion).toBe('lines-2');
    },
  );
});

describe('unknown typography-like classes (R42, D35)', () => {
  it.each<[string, Diag[]]>([
    ['Upper', [['AW101', 0, 5]]],
    ['Type-lg', [['AW101', 0, 7]]],
    ['bold', [['AW101', 0, 4]]],
    ['italics', [['AW101', 0, 7]]],
    ['uppercase', [['AW101', 0, 9]]],
  ])('%s -> only the diagnostic', (look, diags) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY_STYLE);
    expect(result.props).toStrictEqual(EMPTY_PROPS);
    expect(diagsOf(look)).toStrictEqual(diags);
  });
});

describe('robustness (R1, R2, R3)', () => {
  const NASTY = [
    'type-',
    'type',
    'lines-',
    'lines',
    'weight-',
    'weight-bold-',
    'leading-',
    'leading=',
    'type=',
    'type=abc',
    'type=-4',
    'lines-1.5',
    'lines--1',
    'lines-abc',
    'lines-99999999999999999999999',
    'type-lg(',
    'lines-2)',
    'italic(lines-2',
    'type-lg  ',
    'lines-2\tlines-3\n',
  ];

  it.each(NASTY)('%j never throws and returns the three parts', (look) => {
    const result = resolveLook(look);
    expect(Object.keys(result).sort()).toStrictEqual([
      'diagnostics',
      'props',
      'style',
    ]);
    expect(Array.isArray(result.style.layers)).toBe(true);
    expect(Array.isArray(result.props.layers)).toBe(true);
  });

  it.each([
    'type-lg weight-bold leading-tight align-center font-mono upper lines-2',
    'type=10.5 leading=1.4 italic underline',
    'lines-0 type-4xl weight=600',
  ])('%j survives a JSON round trip unchanged (R3)', (look) => {
    const result = resolveLook(look);
    expect(JSON.parse(JSON.stringify(result))).toStrictEqual(result);
  });

  it('is deterministic (R4)', () => {
    const look = 'type-lg lines-2 weight=600 type-4xl';
    expect(resolveLook(look)).toStrictEqual(resolveLook(look));
  });

  it('the full sintaxe 7.1 typography set in one look', () => {
    expect(
      resolveLook(
        'type-lg weight-bold leading-tight align-center font-mono upper lines-2',
      ),
    ).toStrictEqual({
      style: styleOf({
        fontSize: 18,
        fontWeight: 700,
        lineHeight: ratio(1.25),
        textAlign: 'center',
        fontFamily: 'mono',
        textTransform: 'uppercase',
      }),
      props: propsOf({ numberOfLines: 2 }),
      diagnostics: [],
    });
  });
});
