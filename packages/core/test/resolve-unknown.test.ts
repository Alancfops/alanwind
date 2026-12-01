import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';
import { parseLook } from '../src/parser/parse-look.js';
import { resolveItems } from '../src/resolve/resolve-items.js';
import { defaultTheme } from '../src/theme/default-theme.js';
import { createVocabulary } from '../src/vocabulary/index.js';
import type { FreeFormDefinition } from '../src/vocabulary/types.js';

// Golden tests of the empty registry: no family has classes yet (task 021), so
// every class-like token is unknown. Expected values come from
// docs/specs/sintaxe.md (R2, R42, section 7.6) and funcionamento-interno.md
// (R1, R39, section 6), written by hand.

type Diag = readonly [code: string, start: number, end: number];

const EMPTY = {
  style: { layers: [] },
  props: { layers: [] },
} as const;

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

describe('empty look (R1, section 6)', () => {
  it.each([[''], [' '], ['   '], ['\t'], ['\n'], [' \t\n ']])(
    '%j resolves to the empty IR with no diagnostic',
    (look) => {
      expect(resolveLook(look)).toStrictEqual({ ...EMPTY, diagnostics: [] });
    },
  );
});

describe('unknown class (R2, R42, sintaxe 7.6)', () => {
  it.each<[string, Diag[]]>([
    [
      'foo bar',
      [
        ['AW101', 0, 3],
        ['AW101', 4, 7],
      ],
    ],
    ['Pad-4', [['AW101', 0, 5]]],
    ['pad_4', [['AW101', 0, 5]]],
    ['a', [['AW101', 0, 1]]],
    ['qux-4', [['AW101', 0, 5]]],
    [
      '  foo   bar  ',
      [
        ['AW101', 2, 5],
        ['AW101', 8, 11],
      ],
    ],
    [
      'foo\tbar',
      [
        ['AW101', 0, 3],
        ['AW101', 4, 7],
      ],
    ],
  ])('%j gives only AW101 and an empty IR', (look, expected) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY.style);
    expect(result.props).toStrictEqual(EMPTY.props);
    expect(diagsOf(look)).toStrictEqual(expected);
  });

  it('an unknown class never makes the call throw', () => {
    expect(() => resolveLook('foo bar Pad-4 pad_4 ???')).not.toThrow();
  });

  it('every diagnostic of the vocabulary has severity and message', () => {
    for (const d of resolveLook('foo').diagnostics) {
      expect(['error', 'warning']).toContain(d.severity);
      expect(typeof d.message).toBe('string');
    }
  });
});

describe('bare variant name (R16, sintaxe 7.6)', () => {
  it('hover alone is AW005[0,5) with the hover(...) suggestion', () => {
    const result = resolveLook('hover');
    expect(result.style).toStrictEqual(EMPTY.style);
    expect(result.props).toStrictEqual(EMPTY.props);
    expect(diagsOf('hover')).toStrictEqual([['AW005', 0, 5]]);
  });

  it('a bare variant after a class reports the right span', () => {
    expect(diagsOf('foo hover')).toStrictEqual([
      ['AW101', 0, 3],
      ['AW005', 4, 9],
    ]);
  });
});

// Syntax-only errors from task 020 must reach the ResolvedLook with the same
// positions (sintaxe 7.6). Rows that need a real class (`pad-4 ...`) live in
// the family tasks. AW004 (unknown variant) and the contents of `name(...)`
// belong to task 028, and the `/` rules of hex colors to the color family (025).
describe('syntax errors reach the ResolvedLook (sintaxe 7.6, D88)', () => {
  it.each<[string, Diag[]]>([
    ['hover(', [['AW001', 0, 6]]],
    ['hover(dark(pad-2', [['AW001', 0, 16]]],
    [')', [['AW002', 0, 1]]],
    ['hover()', [['AW003', 0, 7]]],
    ['hover:bg-raised', [['AW006', 0, 15]]],
    ['w=', [['AW007', 0, 2]]],
    ['=50', [['AW007', 0, 3]]],
    ['w=10rem', [['AW008', 0, 7]]],
    ['bg=#12', [['AW008', 0, 6]]],
    ['w=10,5', [['AW008', 0, 6]]],
    ['w=.5', [['AW008', 0, 4]]],
  ])('%j', (look, expected) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY.style);
    expect(result.props).toStrictEqual(EMPTY.props);
    expect(diagsOf(look)).toStrictEqual(expected);
  });

  it('hover:bg-raised suggests hover(bg-raised)', () => {
    expect(resolveLook('hover:bg-raised').diagnostics[0]?.suggestion).toBe(
      'hover(bg-raised)',
    );
  });
});

describe('bad part dropped, the rest kept (R42)', () => {
  it.each<[string, Diag[]]>([
    // foo and qux-4 are unknown names, so each is an AW101 beside AW002.
    [
      'foo qux-4)',
      [
        ['AW101', 0, 3],
        ['AW101', 4, 9],
        ['AW002', 9, 10],
      ],
    ],
    [
      'foo bar) baz',
      [
        ['AW101', 0, 3],
        ['AW101', 4, 7],
        ['AW002', 7, 8],
        ['AW101', 9, 12],
      ],
    ],
  ])('%j', (look, expected) => {
    const result = resolveLook(look);
    expect(result.style).toStrictEqual(EMPTY.style);
    expect(result.props).toStrictEqual(EMPTY.props);
    expect(diagsOf(look)).toStrictEqual(expected);
  });

  // sintaxe 7.6 (R50): the stray `)` is dropped and the variant still holds
  // its item, so pad-2 applies under [hover].
  it('hover(pad-2)) keeps pad-2 under hover and reports the stray )', () => {
    const result = resolveLook('hover(pad-2))');
    expect(result.style).toStrictEqual({
      layers: [
        {
          when: [{ kind: 'state', state: 'hover' }],
          declarations: {
            paddingTop: 8,
            paddingRight: 8,
            paddingBottom: 8,
            paddingLeft: 8,
          },
        },
      ],
    });
    expect(result.props).toStrictEqual(EMPTY.props);
    expect(diagsOf('hover(pad-2))')).toStrictEqual([['AW002', 12, 13]]);
  });
});

describe('diagnostic order (R39)', () => {
  it('two diagnostics at the same start come in code order', () => {
    // hover(foo)bar: foo inside the variant is AW101[6,9); AW010 and AW101
    // both start at 10 for the glued `bar` (sintaxe 7.6), AW010 first.
    expect(diagsOf('hover(foo)bar')).toStrictEqual([
      ['AW101', 6, 9],
      ['AW010', 10, 13],
      ['AW101', 10, 13],
    ]);
  });

  it('diagnostics are sorted by start whatever the source of each', () => {
    const starts = resolveLook('foo hover( bar ) baz) qux').diagnostics.map(
      (d) => d.position.start,
    );
    expect(starts).toStrictEqual([...starts].sort((a, b) => a - b));
  });
});

// A fake family: the real ones come with tasks 022 to 027, so these tests never
// depend on a real class being absent.
describe('a fake registry (createVocabulary)', () => {
  const vocabulary = createVocabulary([
    {
      classes: [
        {
          name: 'pad-x-2',
          specificity: 2,
          declare: () => [
            { target: 'style', property: 'pad.left', ir: { paddingLeft: 8 } },
            { target: 'style', property: 'pad.right', ir: { paddingRight: 8 } },
          ],
        },
        {
          name: 'lines-2',
          specificity: 1,
          declare: () => [
            { target: 'props', property: 'lines', ir: { numberOfLines: 2 } },
          ],
        },
        { name: 'weight-bold', specificity: 1, declare: () => [] },
      ],
      freeForms: [
        {
          family: 'pad',
          accepts: {
            number: true,
            percent: true,
            negative: false,
            color: false,
          },
          specificity: 1,
          declare: (value) => [
            {
              target: 'style',
              property: 'pad.top',
              ir: { paddingTop: value.kind === 'number' ? value.value : 0 },
            },
          ],
        },
      ],
      reject: (name) =>
        name === 'pad-17' ? { code: 'AW103', args: ['17', 'pad'] } : undefined,
    },
  ]);

  function resolve(look: string) {
    return resolveItems(parseLook(look).items, defaultTheme, vocabulary);
  }

  function codesAt(look: string) {
    return resolve(look).diagnostics.map((d) => [
      d.code,
      d.position.start,
      d.position.end,
    ]);
  }

  it('knows only the names the families gave it', () => {
    expect(resolve('pad-x-2').diagnostics).toStrictEqual([]);
    expect(resolve('pad-x-2').classes).toHaveLength(1);
    const unknown = resolve('foo pad-x-2').diagnostics;
    expect(
      unknown.map((d) => [d.code, d.position.start, d.position.end]),
    ).toStrictEqual([['AW101', 0, 3]]);
  });

  it('turns a known class into its declarations (R2)', () => {
    const { classes, diagnostics } = resolve('pad-x-2');
    expect(diagnostics).toStrictEqual([]);
    expect(classes).toStrictEqual([
      {
        position: { start: 0, end: 7 },
        when: [], // outside any variant: always applies (R14)
        specificity: 2,
        declarations: [
          { target: 'style', property: 'pad.left', ir: { paddingLeft: 8 } },
          { target: 'style', property: 'pad.right', ir: { paddingRight: 8 } },
        ],
      },
    ]);
  });

  it('keeps a props class on the props target', () => {
    const [item] = resolve('lines-2').classes;
    expect(item?.declarations.map((d) => d.target)).toStrictEqual(['props']);
  });

  it('lets a family reject a name with its own code and span (R21)', () => {
    // sintaxe 7.6: pad-17 is AW103[0,6).
    expect(resolve('pad-17').classes).toStrictEqual([]);
    expect(codesAt('pad-17')).toStrictEqual([['AW103', 0, 6]]);
  });

  it('reports a negative free value the family does not take as AW008 (R19)', () => {
    // sintaxe 7.6: w=-5 is AW008[0,4); here the family is pad, 6 characters.
    expect(resolve('pad=-4').classes).toStrictEqual([]);
    expect(codesAt('pad=-4')).toStrictEqual([['AW008', 0, 6]]);
  });

  it('accepts a percent free value when the family declares it (R21)', () => {
    expect(codesAt('pad=10%')).toStrictEqual([]);
    expect(resolve('pad=10%').classes).toHaveLength(1);
  });

  it('tells a family without free value (AW009) from an unknown one (R21)', () => {
    // sintaxe 7.6: weight=600 is AW009[0,10).
    expect(codesAt('weight=600')).toStrictEqual([['AW009', 0, 10]]);
    expect(codesAt('foo=600')).toStrictEqual([['AW101', 0, 7]]);
  });

  it('suggests the closest family for an unknown free token (R51)', () => {
    expect(resolve('pab=10').diagnostics[0]?.suggestion).toBe('pad=10');
  });

  it('answers which families take a free value and a color', () => {
    expect(vocabulary.findFreeForms('pad')[0]?.accepts.color).toBe(false);
    expect(vocabulary.findFreeForms('weight')).toStrictEqual([]);
  });

  it('reports a bare variant name as AW005 with the hover(...) hint (R16)', () => {
    const [diagnostic] = resolve('hover').diagnostics;
    expect([diagnostic?.code, diagnostic?.suggestion]).toStrictEqual([
      'AW005',
      'hover(...)',
    ]);
    expect(codesAt('hover')).toStrictEqual([['AW005', 0, 5]]);
  });

  it('suggests the closest registered name (R51)', () => {
    expect(resolve('pad-x-3').diagnostics[0]?.suggestion).toBe('pad-x-2');
  });

  it('gives no suggestion when nothing is within distance 2', () => {
    expect(resolve('zzzzzzzz').diagnostics[0]?.suggestion).toBeUndefined();
  });

  it('an empty registry rejects every name', () => {
    const empty = createVocabulary([]);
    const { classes, diagnostics } = resolveItems(
      parseLook('pad-x-2 foo').items,
      defaultTheme,
      empty,
    );
    expect(classes).toStrictEqual([]);
    expect(diagnostics.map((d) => d.code)).toStrictEqual(['AW101', 'AW101']);
  });

  describe('registration conflicts', () => {
    const noDeclarations = () => [];
    const colorForm: FreeFormDefinition = {
      family: 'border',
      accepts: { number: false, percent: false, negative: false, color: true },
      specificity: 1,
      declare: noDeclarations,
    };

    it('throws when a class name repeats across families', () => {
      expect(() =>
        createVocabulary([
          {
            classes: [
              { name: 'dup-1', specificity: 1, declare: noDeclarations },
            ],
            freeForms: [],
          },
          {
            classes: [
              { name: 'dup-1', specificity: 1, declare: noDeclarations },
            ],
            freeForms: [],
          },
        ]),
      ).toThrow();
    });

    it('throws when a family has two free forms for color', () => {
      expect(() =>
        createVocabulary([
          { classes: [], freeForms: [colorForm, { ...colorForm }] },
        ]),
      ).toThrow('border');
    });

    it('lets a number form and a color form share the border family', () => {
      const numberForm: FreeFormDefinition = {
        ...colorForm,
        accepts: {
          number: true,
          percent: false,
          negative: false,
          color: false,
        },
      };
      const shared = createVocabulary([
        { classes: [], freeForms: [numberForm, colorForm] },
      ]);
      expect(shared.findFreeForms('border')).toHaveLength(2);
    });
  });
});
