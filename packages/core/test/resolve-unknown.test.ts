import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';
import { parseLook } from '../src/parser/parse-look.js';
import { resolveItems } from '../src/resolve/resolve-items.js';
import { defaultTheme } from '../src/theme/default-theme.js';
import { createVocabulary } from '../src/vocabulary/index.js';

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
    ['pad-4', [['AW101', 0, 5]]],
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
    // pad-4 and bg-raised are unknown here, so each is an AW101 beside AW002.
    [
      'pad-4 bg-raised)',
      [
        ['AW101', 0, 5],
        ['AW101', 6, 15],
        ['AW002', 15, 16],
      ],
    ],
    ['hover(pad-2))', [['AW002', 12, 13]]],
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
});

describe('diagnostic order (R39)', () => {
  it('two diagnostics at the same start come in code order', () => {
    // hover(bg-raised)pad-4: AW010 and AW101 both start at 16 (sintaxe 7.6).
    // The inside of hover(...) is task 028, so nothing is reported at 6.
    expect(diagsOf('hover(bg-raised)pad-4')).toStrictEqual([
      ['AW010', 16, 21],
      ['AW101', 16, 21],
    ]);
  });

  it('diagnostics are sorted by start whatever the source of each', () => {
    const starts = resolveLook('foo hover( bar ) baz) qux').diagnostics.map(
      (d) => d.position.start,
    );
    expect(starts).toStrictEqual([...starts].sort((a, b) => a - b));
  });
});

describe('a fake registry (createVocabulary)', () => {
  const vocabulary = createVocabulary([
    {
      classes: [
        {
          name: 'pad-x-2',
          specificity: 2,
          declare: () => [
            { target: 'style', property: 'pad.left', ir: { paddingLeft: 8 } },
          ],
        },
      ],
      freeForms: [],
    },
  ]);

  function resolve(look: string) {
    return resolveItems(parseLook(look).items, defaultTheme, vocabulary);
  }

  it('knows only the names the families gave it', () => {
    expect(resolve('pad-x-2').diagnostics).toStrictEqual([]);
    expect(resolve('pad-x-2').classes).toHaveLength(1);
    const unknown = resolve('foo pad-x-2').diagnostics;
    expect(
      unknown.map((d) => [d.code, d.position.start, d.position.end]),
    ).toStrictEqual([['AW101', 0, 3]]);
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
});
