import { describe, expect, it } from 'vitest';
import { parseLook } from '../src/parser/parse-look.js';
import { resolveItems } from '../src/resolve/resolve-items.js';
import { resolveLook } from '../src/resolve/resolve-look.js';
import { defaultTheme } from '../src/theme/default-theme.js';
import { createVocabulary } from '../src/vocabulary/index.js';
import type { ClassFamily } from '../src/vocabulary/types.js';

// A fake family: the real ones come with tasks 022 to 027.
const fakeFamily: ClassFamily = {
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
      accepts: { number: true, percent: true, negative: false, color: false },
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
};

const vocabulary = createVocabulary([fakeFamily]);

function resolve(look: string) {
  return resolveItems(parseLook(look).items, defaultTheme, vocabulary);
}

describe('resolveItems with a registry', () => {
  it('turns a known class into its declarations', () => {
    const { classes, diagnostics } = resolve('pad-x-2');
    expect(diagnostics).toEqual([]);
    expect(classes).toEqual([
      {
        position: { start: 0, end: 7 },
        specificity: 2,
        declarations: [
          { target: 'style', property: 'pad.left', ir: { paddingLeft: 8 } },
          { target: 'style', property: 'pad.right', ir: { paddingRight: 8 } },
        ],
      },
    ]);
  });

  it('suggests the closest class name', () => {
    const { diagnostics } = resolve('pad-x-3 Pad-x-2');
    expect(diagnostics.map((d) => [d.code, d.suggestion])).toEqual([
      ['AW101', 'pad-x-2'],
      ['AW101', 'pad-x-2'],
    ]);
  });

  it('lets a family reject a name with its own diagnostic', () => {
    const { classes, diagnostics } = resolve('pad-17');
    expect(classes).toEqual([]);
    expect(diagnostics).toMatchObject([
      { code: 'AW103', position: { start: 0, end: 6 } },
    ]);
  });

  it('reports a free value the family does not accept as AW008', () => {
    const codes = ['pad=-4', 'pad=10%'].map((look) =>
      resolve(look)
        .diagnostics.map((d) => d.code)
        .join(),
    );
    expect(codes).toEqual(['AW008', '']);
  });

  it('tells a family without free value (AW009) from an unknown one', () => {
    const codes = ['weight=600', 'foo=600'].map((look) =>
      resolve(look)
        .diagnostics.map((d) => d.code)
        .join(),
    );
    expect(codes).toEqual(['AW009', 'AW101']);
  });

  it('suggests the closest family for an unknown free token', () => {
    const [diagnostic] = resolve('pab=10').diagnostics;
    expect(diagnostic?.suggestion).toBe('pad=10');
  });

  it('answers which families take a color', () => {
    expect(vocabulary.findFreeForm('pad')?.accepts.color).toBe(false);
    expect(vocabulary.findFreeForm('bg')).toBeUndefined();
  });

  it('reports a bare variant name as AW005', () => {
    expect(resolve('hover').diagnostics).toMatchObject([
      { code: 'AW005', suggestion: 'hover(...)' },
    ]);
  });
});

describe('resolveLook', () => {
  it('returns the three parts for an empty look', () => {
    expect(resolveLook('  ')).toEqual({
      style: { layers: [] },
      props: { layers: [] },
      diagnostics: [],
    });
  });

  it('sorts the syntax and vocabulary diagnostics together', () => {
    const { diagnostics } = resolveLook('foo bar) baz');
    expect(diagnostics.map((d) => [d.code, d.position.start])).toEqual([
      ['AW101', 0],
      ['AW101', 4],
      ['AW002', 7],
      ['AW101', 9],
    ]);
  });
});
