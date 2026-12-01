import { describe, expect, it } from 'vitest';
import type { Condition, ConditionAtom, StyleLayer } from '../src';
import { resolveLook } from '../src';

// Golden tests of the conflict rule between classes (task 029, D58, D145).
// Expected values are written by hand from the spec, never taken from the
// implementation:
// - docs/specs/sintaxe.md R35 to R40, R68, sections 3.6, 5.9, 7.4 and 8
// - docs/specs/funcionamento-interno.md R7 to R12, sections 5.2 and 5.3
//
// Out of scope: `between` (task 031) and shortcuts (task 035).

const HOVER: ConditionAtom = { kind: 'state', state: 'hover' };
const PRESS: ConditionAtom = { kind: 'state', state: 'press' };
const DARK: ConditionAtom = { kind: 'scheme', scheme: 'dark' };

type Declarations = StyleLayer['declarations'];

/** `PAD(n)` of funcionamento-interno.md section 4. */
function PAD(n: number): Declarations {
  return {
    paddingTop: n,
    paddingRight: n,
    paddingBottom: n,
    paddingLeft: n,
  };
}

/** `T(light, dark)` of funcionamento-interno.md section 4. */
function T(light: string, dark: string) {
  return {
    light: { rgb: light, alpha: 1 },
    dark: { rgb: dark, alpha: 1 },
  };
}

// Colors from the spec examples (funcionamento-interno.md 5.1 to 5.3).
const SURFACE = T('#FFFFFF', '#1E1E22');
const RAISED = T('#FFFFFF', '#28282D');
const PRIMARY = T('#2563EB', '#8AB4FF');
const PRIMARY_HOVER = T('#1D4FD8', '#A6C6FF');
const PRIMARY_HALF = {
  light: { rgb: '#2563EB', alpha: 0.5 },
  dark: { rgb: '#8AB4FF', alpha: 0.5 },
};
const WHITE_FREE = T('#FFFFFF', '#FFFFFF'); // bg=#fff (5.1)

function layer(when: Condition, declarations: Declarations) {
  return { when, declarations };
}

/** Style layers of a look. */
function styleOf(look: string) {
  return resolveLook(look).style.layers;
}

/** Diagnostics of a look as [code, start, end]. */
function diagsOf(look: string) {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

// ---------------------------------------------------------------------------
// R35, R36, R10: bigger specificity wins, whatever the order, no warning
// ---------------------------------------------------------------------------
describe('specificity wins by property, without warning (R35, R36, R10)', () => {
  // sintaxe.md 7.4; funcionamento-interno.md 5.2
  const SIDES_8_16 = {
    paddingTop: 16,
    paddingBottom: 16,
    paddingLeft: 8,
    paddingRight: 8,
  };

  it.each([
    ['pad-4 pad-x-2', SIDES_8_16],
    ['pad-x-2 pad-4', SIDES_8_16],
    [
      'pad-top-2 pad-y-4 pad-4',
      { paddingTop: 8, paddingBottom: 16, paddingLeft: 16, paddingRight: 16 },
    ],
    ['pad-y-4 pad-top-2', { paddingTop: 8, paddingBottom: 16 }],
    ['pad-top-2 pad-y-4', { paddingTop: 8, paddingBottom: 16 }],
  ])('%s', (look, declarations) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([layer([], declarations)]);
    expect(result.props.layers).toStrictEqual([]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // R10: the order of writing does not change the IR
  it('pad-4 pad-x-2 and pad-x-2 pad-4 give the same IR (R10)', () => {
    expect(resolveLook('pad-4 pad-x-2')).toStrictEqual(
      resolveLook('pad-x-2 pad-4'),
    );
  });

  it('every order of pad, pad-x and pad-top gives the same IR (R36)', () => {
    const items = ['pad-4', 'pad-x-2', 'pad-top-8'];
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const expected = [
      layer([], {
        paddingTop: 32,
        paddingBottom: 16,
        paddingLeft: 8,
        paddingRight: 8,
      }),
    ];
    for (const order of orders) {
      const look = order.map((i) => items[i]).join(' ');
      expect(resolveLook(look).style.layers, look).toStrictEqual(expected);
      expect(resolveLook(look).diagnostics, look).toStrictEqual([]);
    }
  });

  // 5.9: free value has the specificity of the family
  it.each([
    ['pad=10 pad-x-2', { ...PAD(10), paddingLeft: 8, paddingRight: 8 }],
    ['pad-x-2 pad=10', { ...PAD(10), paddingLeft: 8, paddingRight: 8 }],
  ])('%s (free value, level 1)', (look, declarations) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([layer([], declarations)]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // 5.9: no overlap between pad-x and pad-y, so no conflict at all
  it('pad-x-2 pad-y-4 do not dispute anything', () => {
    const result = resolveLook('pad-x-2 pad-y-4');
    expect(result.style.layers).toStrictEqual([
      layer([], {
        paddingLeft: 8,
        paddingRight: 8,
        paddingTop: 16,
        paddingBottom: 16,
      }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // 5.9 table, analogies (D127, D139)
  it.each([
    [
      'margin-4 margin-x-2',
      {
        marginTop: 16,
        marginBottom: 16,
        marginLeft: 8,
        marginRight: 8,
      },
    ],
    [
      'margin-x-2 margin-4',
      {
        marginTop: 16,
        marginBottom: 16,
        marginLeft: 8,
        marginRight: 8,
      },
    ],
    ['size-10 w-2', { width: 8, height: 40 }],
    ['w-2 size-10', { width: 8, height: 40 }],
    ['gap-4 gap-x-2', { rowGap: 16, columnGap: 8 }],
    ['gap-x-2 gap-4', { rowGap: 16, columnGap: 8 }],
    [
      'border border-top-2',
      {
        borderTopWidth: 2,
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderLeftWidth: 1,
      },
    ],
    [
      'border-top-2 border',
      {
        borderTopWidth: 2,
        borderRightWidth: 1,
        borderBottomWidth: 1,
        borderLeftWidth: 1,
      },
    ],
    [
      'round-top-lg round-md',
      {
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
        borderBottomRightRadius: 8,
        borderBottomLeftRadius: 8,
      },
    ],
    [
      'round-md round-top-lg',
      {
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
        borderBottomRightRadius: 8,
        borderBottomLeftRadius: 8,
      },
    ],
    // level 3 (a corner) beats level 2 (two corners), whatever the order
    [
      'round-bottom-left-md round-bottom-lg',
      { borderBottomLeftRadius: 8, borderBottomRightRadius: 12 },
    ],
    [
      'round-bottom-lg round-bottom-left-md',
      { borderBottomLeftRadius: 8, borderBottomRightRadius: 12 },
    ],
  ])('%s', (look, declarations) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([layer([], declarations)]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // sintaxe.md 7.4 and its note: center-x (level 2) beats center (level 1) in
  // place.x; same value, so nothing changes, and no warning (levels differ)
  it.each(['center center-x', 'center-x center'])('%s', (look) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([
      layer([], { justifyContent: 'center', alignItems: 'center' }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // 5.9: x-start (level 2) beats center (level 1) only on the x axis
  it.each(['x-start center', 'center x-start'])('%s', (look) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([
      layer([], { alignItems: 'flex-start', justifyContent: 'center' }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });
});

// ---------------------------------------------------------------------------
// R37, R38, R9: same level, the last written wins, AW201 on the discarded one
// ---------------------------------------------------------------------------
describe('same level: the last wins with AW201 (R37, R38, R9)', () => {
  it.each([
    ['bg-primary bg-surface', SURFACE, [['AW201', 0, 10]]],
    ['bg-surface bg-primary', PRIMARY, [['AW201', 0, 10]]],
    ['bg-primary bg=#fff', WHITE_FREE, [['AW201', 0, 10]]],
    // 5.9 notes: roles, opacity suffix, -hover and free colors share `bg`
    ['bg-primary bg-primary-50', PRIMARY_HALF, [['AW201', 0, 10]]],
    ['bg-primary bg-primary-hover', PRIMARY_HOVER, [['AW201', 0, 10]]],
    ['bg-primary-50 bg-primary', PRIMARY, [['AW201', 0, 13]]],
  ])('%s', (look, color, diags) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([
      layer([], { backgroundColor: color }),
    ]);
    expect(diagsOf(look)).toStrictEqual(diags);
    for (const d of result.diagnostics) {
      expect(d.severity).toBe('warning');
    }
  });

  it('bg-primary bg-surface: warning, and no suggestion needed (5.2)', () => {
    const [d] = resolveLook('bg-primary bg-surface').diagnostics;
    expect(d?.code).toBe('AW201');
    expect(d?.severity).toBe('warning');
    expect(d?.position).toStrictEqual({ start: 0, end: 10 });
  });

  it('pad-x-2 pad-x-4 (7.4)', () => {
    const result = resolveLook('pad-x-2 pad-x-4');
    expect(result.style.layers).toStrictEqual([
      layer([], { paddingLeft: 16, paddingRight: 16 }),
    ]);
    expect(diagsOf('pad-x-2 pad-x-4')).toStrictEqual([['AW201', 0, 7]]);
  });

  it('row col (7.4)', () => {
    expect(styleOf('row col')).toStrictEqual([
      layer([], { flexDirection: 'column' }),
    ]);
    expect(diagsOf('row col')).toStrictEqual([['AW201', 0, 3]]);
  });

  it('col row: the last wins in the other direction too', () => {
    expect(styleOf('col row')).toStrictEqual([
      layer([], { flexDirection: 'row' }),
    ]);
    expect(diagsOf('col row')).toStrictEqual([['AW201', 0, 3]]);
  });

  // section 8: same class repeated, the first is the one discarded
  it('pad-4 pad-4 (section 8)', () => {
    expect(styleOf('pad-4 pad-4')).toStrictEqual([layer([], PAD(16))]);
    expect(diagsOf('pad-4 pad-4')).toStrictEqual([['AW201', 0, 5]]);
  });

  // 5.9 note: free value has the family level
  it('pad=10 pad-4: level 1 both, the last wins', () => {
    expect(styleOf('pad=10 pad-4')).toStrictEqual([layer([], PAD(16))]);
    expect(diagsOf('pad=10 pad-4')).toStrictEqual([['AW201', 0, 6]]);
  });

  it('pad-x=10 pad-x-2: level 2 both, the last wins', () => {
    expect(styleOf('pad-x=10 pad-x-2')).toStrictEqual([
      layer([], { paddingLeft: 8, paddingRight: 8 }),
    ]);
    expect(diagsOf('pad-x=10 pad-x-2')).toStrictEqual([['AW201', 0, 8]]);
  });

  // 5.9 table "Qualquer outra": single level
  it.each<[string, Declarations, (string | number)[][]]>([
    ['opacity-50 opacity-75', { opacity: 0.75 }, [['AW201', 0, 10]]],
    ['upper lower', { textTransform: 'lowercase' }, [['AW201', 0, 5]]],
    ['lower upper', { textTransform: 'uppercase' }, [['AW201', 0, 5]]],
  ])('%s', (look, declarations, diags) => {
    expect(styleOf(look)).toStrictEqual([layer([], declarations)]);
    expect(diagsOf(look)).toStrictEqual(diags);
  });

  // Only the discarded class is reported; the survivor and the other
  // properties of the look stay untouched.
  it('bg-primary pad-4 bg-surface: not adjacent, still a conflict', () => {
    expect(styleOf('bg-primary pad-4 bg-surface')).toStrictEqual([
      layer([], { ...PAD(16), backgroundColor: SURFACE }),
    ]);
    expect(diagsOf('bg-primary pad-4 bg-surface')).toStrictEqual([
      ['AW201', 0, 10],
    ]);
  });

  it('three on the same property: one AW201 per discarded class', () => {
    expect(styleOf('bg-primary bg-surface bg-raised')).toStrictEqual([
      layer([], { backgroundColor: RAISED }),
    ]);
    // ordered by position (funcionamento-interno.md R39)
    expect(diagsOf('bg-primary bg-surface bg-raised')).toStrictEqual([
      ['AW201', 0, 10],
      ['AW201', 11, 21],
    ]);
  });

  it('pad-4 pad-4 pad-4', () => {
    expect(styleOf('pad-4 pad-4 pad-4')).toStrictEqual([layer([], PAD(16))]);
    expect(diagsOf('pad-4 pad-4 pad-4')).toStrictEqual([
      ['AW201', 0, 5],
      ['AW201', 6, 11],
    ]);
  });

  // positions are those of the original string (R38 of funcionamento-interno)
  it('extra spaces keep the original positions', () => {
    expect(styleOf('  pad-4   pad-4 ')).toStrictEqual([layer([], PAD(16))]);
    expect(diagsOf('  pad-4   pad-4 ')).toStrictEqual([['AW201', 2, 7]]);
  });

  // mixed: a level-2 tie inside a level-1 base. Only the tied class reports.
  it('pad-4 pad-x-2 pad-x-4', () => {
    expect(styleOf('pad-4 pad-x-2 pad-x-4')).toStrictEqual([
      layer([], {
        paddingTop: 16,
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
      }),
    ]);
    expect(diagsOf('pad-4 pad-x-2 pad-x-4')).toStrictEqual([['AW201', 6, 13]]);
  });

  // level 3 tie on top, with a level 2 class that loses on top without warning
  it('pad-y-4 pad-top-2 pad-top-4', () => {
    expect(styleOf('pad-y-4 pad-top-2 pad-top-4')).toStrictEqual([
      layer([], { paddingTop: 16, paddingBottom: 16 }),
    ]);
    expect(diagsOf('pad-y-4 pad-top-2 pad-top-4')).toStrictEqual([
      ['AW201', 8, 17],
    ]);
  });

  // R10 does not apply in a tie: the order matters for the result
  it('pad-x-2 pad-x-4 and pad-x-4 pad-x-2 differ (tie, R37)', () => {
    expect(styleOf('pad-x-4 pad-x-2')).toStrictEqual([
      layer([], { paddingLeft: 8, paddingRight: 8 }),
    ]);
    expect(diagsOf('pad-x-4 pad-x-2')).toStrictEqual([['AW201', 0, 7]]);
  });
});

// ---------------------------------------------------------------------------
// style x props (sintaxe.md 7.4, funcionamento-interno.md R7)
// ---------------------------------------------------------------------------
describe('props layers (R7)', () => {
  it('lines-2 lines-3 (7.4)', () => {
    const result = resolveLook('lines-2 lines-3');
    expect(result.style.layers).toStrictEqual([]);
    expect(result.props.layers).toStrictEqual([
      { when: [], declarations: { numberOfLines: 3 } },
    ]);
    expect(diagsOf('lines-2 lines-3')).toStrictEqual([['AW201', 0, 7]]);
  });

  it('lines-3 lines-2: the last wins', () => {
    const result = resolveLook('lines-3 lines-2');
    expect(result.props.layers).toStrictEqual([
      { when: [], declarations: { numberOfLines: 2 } },
    ]);
    expect(diagsOf('lines-3 lines-2')).toStrictEqual([['AW201', 0, 7]]);
  });

  it('style and props do not disturb each other', () => {
    const result = resolveLook('lines-2 type-sm lines-3 pad-4 pad-x-2');
    expect(result.style.layers).toStrictEqual([
      layer([], {
        fontSize: 14,
        paddingTop: 16,
        paddingBottom: 16,
        paddingLeft: 8,
        paddingRight: 8,
      }),
    ]);
    expect(result.props.layers).toStrictEqual([
      { when: [], declarations: { numberOfLines: 3 } },
    ]);
    expect(diagsOf('lines-2 type-sm lines-3 pad-4 pad-x-2')).toStrictEqual([
      ['AW201', 0, 7],
    ]);
  });

  // different conditions do not dispute (R9); order of the layers is R16.1
  it('medium(lines-2) lines-4: two layers, no warning', () => {
    const result = resolveLook('medium(lines-2) lines-4');
    expect(result.props.layers).toStrictEqual([
      { when: [], declarations: { numberOfLines: 4 } },
      {
        when: [{ kind: 'screen', from: 'medium', minWidth: 600 }],
        declarations: { numberOfLines: 2 },
      },
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('hover(lines-2 lines-3): conflict inside a variant', () => {
    const result = resolveLook('hover(lines-2 lines-3)');
    expect(result.props.layers).toStrictEqual([
      { when: [HOVER], declarations: { numberOfLines: 3 } },
    ]);
    expect(diagsOf('hover(lines-2 lines-3)')).toStrictEqual([['AW201', 6, 13]]);
  });
});

// ---------------------------------------------------------------------------
// R9, R41: different conditions never dispute
// ---------------------------------------------------------------------------
describe('different conditions do not dispute (R9)', () => {
  it('bg-surface hover(bg-primary-hover) (5.2)', () => {
    const result = resolveLook('bg-surface hover(bg-primary-hover)');
    expect(result.style.layers).toStrictEqual([
      layer([], { backgroundColor: SURFACE }),
      layer([HOVER], { backgroundColor: PRIMARY_HOVER }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('bg-primary hover(bg-raised) (section 8)', () => {
    const result = resolveLook('bg-primary hover(bg-raised)');
    expect(result.style.layers).toStrictEqual([
      layer([], { backgroundColor: PRIMARY }),
      layer([HOVER], { backgroundColor: RAISED }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('hover(bg-primary) press(bg-surface)', () => {
    const result = resolveLook('hover(bg-primary) press(bg-surface)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], { backgroundColor: PRIMARY }),
      layer([PRESS], { backgroundColor: SURFACE }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('pad-4 hover(pad-x-2): no merge across conditions', () => {
    const result = resolveLook('pad-4 hover(pad-x-2)');
    expect(result.style.layers).toStrictEqual([
      layer([], PAD(16)),
      layer([HOVER], { paddingLeft: 8, paddingRight: 8 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // a conflict inside one condition does not leak to the other
  it('hover(bg-primary bg-surface) bg-raised: only the hover one warns', () => {
    const result = resolveLook('hover(bg-primary bg-surface) bg-raised');
    expect(result.style.layers).toStrictEqual([
      layer([], { backgroundColor: RAISED }),
      layer([HOVER], { backgroundColor: SURFACE }),
    ]);
    expect(diagsOf('hover(bg-primary bg-surface) bg-raised')).toStrictEqual([
      ['AW201', 6, 16],
    ]);
  });

  it('bg-primary bg-surface hover(bg-raised): base conflict only', () => {
    const result = resolveLook('bg-primary bg-surface hover(bg-raised)');
    expect(result.style.layers).toStrictEqual([
      layer([], { backgroundColor: SURFACE }),
      layer([HOVER], { backgroundColor: RAISED }),
    ]);
    expect(diagsOf('bg-primary bg-surface hover(bg-raised)')).toStrictEqual([
      ['AW201', 0, 10],
    ]);
  });
});

// ---------------------------------------------------------------------------
// Conflict inside a variant (sintaxe.md 7.4)
// ---------------------------------------------------------------------------
describe('conflict inside a variant', () => {
  it('hover(bg-primary bg-surface) (7.4)', () => {
    const result = resolveLook('hover(bg-primary bg-surface)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], { backgroundColor: SURFACE }),
    ]);
    expect(diagsOf('hover(bg-primary bg-surface)')).toStrictEqual([
      ['AW201', 6, 16],
    ]);
  });

  it('hover(pad-4 pad-x-2): specificity inside a variant, no warning', () => {
    const result = resolveLook('hover(pad-4 pad-x-2)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], {
        paddingTop: 16,
        paddingBottom: 16,
        paddingLeft: 8,
        paddingRight: 8,
      }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('hover(pad-x-2 pad-4): the same IR (R10)', () => {
    expect(resolveLook('hover(pad-x-2 pad-4)')).toStrictEqual(
      resolveLook('hover(pad-4 pad-x-2)'),
    );
  });

  it('dark(hover(pad-x-2 pad-x-4)): nested variant, position of the class', () => {
    const result = resolveLook('dark(hover(pad-x-2 pad-x-4))');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER, DARK], { paddingLeft: 16, paddingRight: 16 }),
    ]);
    expect(diagsOf('dark(hover(pad-x-2 pad-x-4))')).toStrictEqual([
      ['AW201', 11, 18],
    ]);
  });
});

// ---------------------------------------------------------------------------
// D145, R68, R51: layers with the same condition compare as one
// ---------------------------------------------------------------------------
describe('layers with the same condition compare as one (D145, R68)', () => {
  // sintaxe.md 7.4: the first layer [hover, dark] loses its only declaration
  // and disappears (R15); AW201 on the class that lost
  it('dark(hover(bg-raised)) hover(dark(bg-surface)) (7.4)', () => {
    const look = 'dark(hover(bg-raised)) hover(dark(bg-surface))';
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([
      layer([HOVER, DARK], { backgroundColor: SURFACE }),
    ]);
    expect(result.props.layers).toStrictEqual([]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 11, 20]]);
  });

  // funcionamento-interno.md 5.3 and sintaxe.md 7.4 / R68
  it('hover(pad-x-2) hover(pad-4): the loser only loses the disputed side', () => {
    const result = resolveLook('hover(pad-x-2) hover(pad-4)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], { paddingLeft: 8, paddingRight: 8 }),
      layer([HOVER], { paddingTop: 16, paddingBottom: 16 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('hover(pad-4) hover(pad-x-2): the same property values, no warning', () => {
    const result = resolveLook('hover(pad-4) hover(pad-x-2)');
    // order of the layers is the written one (D140); the first keeps what the
    // second did not take
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], { paddingTop: 16, paddingBottom: 16 }),
      layer([HOVER], { paddingLeft: 8, paddingRight: 8 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('hover(pad-x-2) hover(pad-x-4): the first layer disappears', () => {
    const look = 'hover(pad-x-2) hover(pad-x-4)';
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], { paddingLeft: 16, paddingRight: 16 }),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 6, 13]]);
  });

  // 5.3 of sintaxe.md, from task 033
  it('hover(pad-4) hover(pad-2): tie, the last wins, AW201[6,11)', () => {
    const look = 'hover(pad-4) hover(pad-2)';
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([layer([HOVER], PAD(8))]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 6, 11]]);
    expect(result.diagnostics[0]?.severity).toBe('warning');
  });

  it('hover(bg-primary) hover(bg-surface)', () => {
    const look = 'hover(bg-primary) hover(bg-surface)';
    expect(styleOf(look)).toStrictEqual([
      layer([HOVER], { backgroundColor: SURFACE }),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 6, 16]]);
  });

  it('dark(bg-primary) dark(bg-surface)', () => {
    const look = 'dark(bg-primary) dark(bg-surface)';
    expect(styleOf(look)).toStrictEqual([
      layer([DARK], { backgroundColor: SURFACE }),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 5, 15]]);
  });

  it('hover(dark(pad-4)) dark(hover(pad-x-2)): nested order is irrelevant', () => {
    const result = resolveLook('hover(dark(pad-4)) dark(hover(pad-x-2))');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER, DARK], { paddingTop: 16, paddingBottom: 16 }),
      layer([HOVER, DARK], { paddingLeft: 8, paddingRight: 8 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('hover(pad-4) press(pad-2): different conditions, both stay whole', () => {
    const result = resolveLook('hover(pad-4) press(pad-2)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], PAD(16)),
      layer([PRESS], PAD(8)),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // a different property in between does not break the "same condition" rule
  it('hover(bg-primary) hover(pad-4) hover(bg-surface)', () => {
    const look = 'hover(bg-primary) hover(pad-4) hover(bg-surface)';
    expect(styleOf(look)).toStrictEqual([
      layer([HOVER], PAD(16)),
      layer([HOVER], { backgroundColor: SURFACE }),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 6, 16]]);
  });

  // R15, D140: occurrences without conflict stay separate
  it('hover(pad-4) hover(opacity-50) keeps two layers', () => {
    const result = resolveLook('hover(pad-4) hover(opacity-50)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], PAD(16)),
      layer([HOVER], { opacity: 0.5 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // props with the same condition compare as one as well (R7)
  it('hover(lines-2) hover(lines-3)', () => {
    const look = 'hover(lines-2) hover(lines-3)';
    const result = resolveLook(look);
    expect(result.props.layers).toStrictEqual([
      { when: [HOVER], declarations: { numberOfLines: 3 } },
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW201', 6, 13]]);
  });
});

// ---------------------------------------------------------------------------
// R7, R11: structural invariants of the resolved IR
// ---------------------------------------------------------------------------
describe('invariants of the resolved IR (R7, R11)', () => {
  const LOOKS = [
    'pad-4 pad-x-2',
    'pad-top-2 pad-y-4 pad-4',
    'bg-primary bg-surface',
    'hover(pad-x-2) hover(pad-4)',
    'hover(pad-4) hover(pad-2)',
    'dark(hover(bg-raised)) hover(dark(bg-surface))',
    'pad-4 hover(pad-x-2) hover(pad-4) dark(hover(pad-y-2))',
    'lines-2 lines-3 hover(lines-1) hover(lines-2)',
    'gap-4 gap-x-2 gap-y-8 round-md round-top-lg border border-top-2',
  ];

  it.each(LOOKS)(
    '%s: no property repeated among layers of one condition',
    (look) => {
      const { style, props } = resolveLook(look);
      for (const layers of [style.layers, props.layers]) {
        const seen = new Map<string, string>();
        for (const l of layers) {
          expect(Object.keys(l.declarations).length, look).toBeGreaterThan(0);
          for (const key of Object.keys(l.declarations)) {
            const id = `${JSON.stringify(l.when)}|${key}`;
            expect(seen.has(id), `${look}: ${id} repeated`).toBe(false);
            seen.set(id, key);
          }
        }
      }
    },
  );

  it.each(LOOKS)('%s: the IR carries no specificity or order data', (look) => {
    const keys = new Set<string>();
    JSON.stringify(resolveLook(look), (key, value) => {
      keys.add(key);
      return value;
    });
    for (const forbidden of ['specificity', 'order', 'level', 'priority']) {
      expect(keys.has(forbidden), forbidden).toBe(false);
    }
  });

  it.each(LOOKS)('%s: only AW201 warnings, deterministic', (look) => {
    const first = resolveLook(look);
    expect(resolveLook(look)).toStrictEqual(first);
    for (const d of first.diagnostics) {
      expect(d.code).toBe('AW201');
      expect(d.severity).toBe('warning');
      expect(d.position.start).toBeLessThan(d.position.end);
      expect(d.position.end).toBeLessThanOrEqual(look.length);
    }
  });

  // R39: diagnostics ordered by start
  it('diagnostics come ordered by position', () => {
    const look = 'pad-4 pad-4 bg-primary bg-surface hover(pad-2 pad-4)';
    const starts = resolveLook(look).diagnostics.map((d) => d.position.start);
    expect(starts).toStrictEqual([0, 12, 40]);
  });

  // The discarded class text is the one in the position
  it('position points at the text of the discarded class', () => {
    const look = 'bg-primary pad-4 bg-surface';
    const [d] = resolveLook(look).diagnostics;
    expect(look.slice(d?.position.start, d?.position.end)).toBe('bg-primary');
  });
});

// ---------------------------------------------------------------------------
// Break attempts: conflict together with errors and odd inputs
// ---------------------------------------------------------------------------
describe('conflict next to invalid input', () => {
  // R47: invalid classes do not stop the valid ones; they do not dispute
  it('pad-4 pad-17 pad-x-2: the invalid class does not take part', () => {
    const result = resolveLook('pad-4 pad-17 pad-x-2');
    expect(result.style.layers).toStrictEqual([
      layer([], {
        paddingTop: 16,
        paddingBottom: 16,
        paddingLeft: 8,
        paddingRight: 8,
      }),
    ]);
    expect(result.diagnostics.map((d) => d.code)).toStrictEqual(['AW103']);
  });

  it('bg-primary bg-red-600 bg-surface: AW102 and AW201 together', () => {
    const look = 'bg-primary bg-red-600 bg-surface';
    expect(styleOf(look)).toStrictEqual([
      layer([], { backgroundColor: SURFACE }),
    ]);
    // R39: by position
    expect(diagsOf(look)).toStrictEqual([
      ['AW201', 0, 10],
      ['AW102', 11, 21],
    ]);
  });

  // the invalid class is discarded, so the valid one before it is not
  // "overridden" by it
  it('bg-primary bg-red-600: no AW201 against a discarded class', () => {
    const look = 'bg-primary bg-red-600';
    expect(styleOf(look)).toStrictEqual([
      layer([], { backgroundColor: PRIMARY }),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW102', 11, 21]]);
  });

  it('empty and blank looks stay empty', () => {
    for (const look of ['', '   ']) {
      expect(resolveLook(look)).toStrictEqual({
        style: { layers: [] },
        props: { layers: [] },
        diagnostics: [],
      });
    }
  });

  it('a long chain of same-level classes keeps the last and one warning each', () => {
    const count = 200;
    const look = Array.from({ length: count }, () => 'pad-4').join(' ');
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([layer([], PAD(16))]);
    expect(result.diagnostics).toHaveLength(count - 1);
    expect(result.diagnostics[0]?.position).toStrictEqual({ start: 0, end: 5 });
  });

  it('deep nesting with conflict does not throw', () => {
    const look = 'hover(dark(medium(pad-4 pad-2)))';
    const result = resolveLook(look);
    expect(result.style.layers).toHaveLength(1);
    expect(result.style.layers[0]?.declarations).toStrictEqual(PAD(8));
    expect(diagsOf(look)).toStrictEqual([['AW201', 18, 23]]);
  });
});
