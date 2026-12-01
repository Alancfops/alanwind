import { describe, expect, it } from 'vitest';
import type { Condition, ConditionAtom, PropsLayer, StyleLayer } from '../src';
import { resolveLook } from '../src';

// Golden tests of the layers and of the precedence between conditions (task
// 033). Expected values are written by hand from the spec, never taken from
// the implementation:
// - docs/specs/funcionamento-interno.md R15 to R17, R28, sections 5.3, 5.4,
//   5.6 and 6
// - docs/specs/sintaxe.md R41 and section 7.7
//
// Unlike variants.test.ts, here the ORDER of the layers IS asserted (R16).

const HOVER: ConditionAtom = { kind: 'state', state: 'hover' };
const PRESS: ConditionAtom = { kind: 'state', state: 'press' };
const DARK: ConditionAtom = { kind: 'scheme', scheme: 'dark' };
const MEDIUM: ConditionAtom = { kind: 'screen', from: 'medium', minWidth: 600 };
const EXPANDED: ConditionAtom = {
  kind: 'screen',
  from: 'expanded',
  minWidth: 840,
};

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

// Colors taken from the spec examples (5.3): raised, surface, primary and
// primary-hover, as ThemedColor.
const RAISED = T('#FFFFFF', '#28282D');
const SURFACE = T('#FFFFFF', '#1E1E22');
const PRIMARY = T('#2563EB', '#8AB4FF');
const PRIMARY_HOVER = T('#1D4FD8', '#A6C6FF');

function layer(when: Condition, declarations: Declarations): StyleLayer {
  return { when, declarations };
}

function propsLayer(
  when: Condition,
  declarations: PropsLayer['declarations'],
): PropsLayer {
  return { when, declarations };
}

// ---------------------------------------------------------------------------
// R15, D140: one layer per occurrence, no merging, no empty layer
// ---------------------------------------------------------------------------
describe('one layer per occurrence (R15, D140, section 5.3)', () => {
  it('hover(bg-raised) press(bg-surface) hover(pad-4)', () => {
    const result = resolveLook(
      'hover(bg-raised) press(bg-surface) hover(pad-4)',
    );
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], { backgroundColor: RAISED }),
      layer([PRESS], { backgroundColor: SURFACE }),
      layer([HOVER], PAD(16)),
    ]);
    expect(result.props.layers).toStrictEqual([]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  // 5.3: hover(bg-raised) and press(...) each in their own layer, in the
  // written order, and the unconditioned item first (empty condition, R16.1)
  it('bg-primary dark(hover(bg-primary-hover)) (5.3)', () => {
    expect(
      resolveLook('bg-primary dark(hover(bg-primary-hover))').style.layers,
    ).toStrictEqual([
      layer([], { backgroundColor: PRIMARY }),
      layer([HOVER, DARK], { backgroundColor: PRIMARY_HOVER }),
    ]);
  });

  it('bg-primary hover(dark(bg-primary-hover)) (same IR)', () => {
    expect(
      resolveLook('bg-primary hover(dark(bg-primary-hover))').style.layers,
    ).toStrictEqual([
      layer([], { backgroundColor: PRIMARY }),
      layer([HOVER, DARK], { backgroundColor: PRIMARY_HOVER }),
    ]);
  });

  it('press(hover(bg-raised)) is one layer [hover, press]', () => {
    expect(resolveLook('press(hover(bg-raised))').style.layers).toStrictEqual([
      layer([HOVER, PRESS], { backgroundColor: RAISED }),
    ]);
  });

  // R15: same condition, different occurrences, no merge. (The conflict
  // between them, section 5.3 `hover(pad-x-2) hover(pad-4)`, is task 029.)
  it('hover(pad-4) hover(opacity-50) keeps two [hover] layers', () => {
    const result = resolveLook('hover(pad-4) hover(opacity-50)');
    expect(result.style.layers).toStrictEqual([
      layer([HOVER], PAD(16)),
      layer([HOVER], { opacity: 0.5 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('items without variant form one single empty-condition layer', () => {
    expect(resolveLook('pad-4 bg-primary').style.layers).toStrictEqual([
      layer([], { ...PAD(16), backgroundColor: PRIMARY }),
    ]);
  });

  it('items without variant stay in one layer even around a variant', () => {
    expect(
      resolveLook('pad-4 hover(bg-raised) opacity-50').style.layers,
    ).toStrictEqual([
      layer([], { ...PAD(16), opacity: 0.5 }),
      layer([HOVER], { backgroundColor: RAISED }),
    ]);
  });
});

describe('no empty layer (R15, D135)', () => {
  it.each([[''], ['   '], ['hover()'], ['hover(  )']])(
    '"%s" has no layers',
    (look) => {
      const result = resolveLook(look);
      expect(result.style.layers).toStrictEqual([]);
      expect(result.props.layers).toStrictEqual([]);
    },
  );

  it('a look with only props has no style layer', () => {
    const result = resolveLook('lines-2');
    expect(result.style.layers).toStrictEqual([]);
    expect(result.props.layers).toStrictEqual([
      propsLayer([], { numberOfLines: 2 }),
    ]);
  });

  it('a look with only style has no props layer', () => {
    const result = resolveLook('hover(pad-4) medium(opacity-50)');
    expect(result.props.layers).toStrictEqual([]);
    for (const l of result.style.layers) {
      expect(Object.keys(l.declarations).length).toBeGreaterThan(0);
    }
  });

  it('a contradictory condition creates no layer (R44)', () => {
    const result = resolveLook('dark(light(pad-4)) pad-2');
    expect(result.style.layers).toStrictEqual([layer([], PAD(8))]);
    expect(result.diagnostics.map((d) => d.code)).toStrictEqual(['AW202']);
  });
});

// ---------------------------------------------------------------------------
// R16: total order (section 5.4 and section 6)
// ---------------------------------------------------------------------------
describe('screen ranges, section 5.4', () => {
  const expected = [
    layer([], PAD(8)),
    layer([MEDIUM], PAD(16)),
    layer([EXPANDED], PAD(24)),
  ];

  it.each([
    ['pad-2 medium(pad-4) expanded(pad-6)'],
    ['pad-2 expanded(pad-6) medium(pad-4)'], // the bigger range comes after
  ])('%s', (look) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual(expected);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('range before the unconditioned item still comes after it', () => {
    expect(
      resolveLook('expanded(pad-6) medium(pad-4) pad-2').style.layers,
    ).toStrictEqual(expected);
  });
});

describe('order table, section 5.4 (R16, D117)', () => {
  it('hover(bg-raised) bg-primary: [] then [hover]', () => {
    expect(
      resolveLook('hover(bg-raised) bg-primary').style.layers,
    ).toStrictEqual([
      layer([], { backgroundColor: PRIMARY }),
      layer([HOVER], { backgroundColor: RAISED }),
    ]);
  });

  it('dark(hover(bg-raised)) hover(bg-surface): [hover] then [hover, dark]', () => {
    expect(
      resolveLook('dark(hover(bg-raised)) hover(bg-surface)').style.layers,
    ).toStrictEqual([
      layer([HOVER], { backgroundColor: SURFACE }),
      layer([HOVER, DARK], { backgroundColor: RAISED }),
    ]);
  });

  it('pad-x-2 medium(pad-4): [] then [medium]', () => {
    expect(resolveLook('pad-x-2 medium(pad-4)').style.layers).toStrictEqual([
      layer([], { paddingLeft: 8, paddingRight: 8 }),
      layer([MEDIUM], PAD(16)),
    ]);
  });

  it('medium(lines-2) lines-4: props [] then [medium]', () => {
    const result = resolveLook('medium(lines-2) lines-4');
    expect(result.props.layers).toStrictEqual([
      propsLayer([], { numberOfLines: 4 }),
      propsLayer([MEDIUM], { numberOfLines: 2 }),
    ]);
    expect(result.style.layers).toStrictEqual([]);
    expect(result.diagnostics).toStrictEqual([]);
  });
});

describe('props, section 5.6 (R28)', () => {
  it('lines-2', () => {
    expect(resolveLook('lines-2')).toStrictEqual({
      style: { layers: [] },
      props: { layers: [propsLayer([], { numberOfLines: 2 })] },
      diagnostics: [],
    });
  });

  it('type-sm lines-2', () => {
    const result = resolveLook('type-sm lines-2');
    expect(result.style.layers).toStrictEqual([layer([], { fontSize: 14 })]);
    expect(result.props.layers).toStrictEqual([
      propsLayer([], { numberOfLines: 2 }),
    ]);
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('medium(lines-2) lines-4 (two layers, no diagnostic)', () => {
    expect(resolveLook('medium(lines-2) lines-4')).toStrictEqual({
      style: { layers: [] },
      props: {
        layers: [
          propsLayer([], { numberOfLines: 4 }),
          propsLayer([MEDIUM], { numberOfLines: 2 }),
        ],
      },
      diagnostics: [],
    });
  });

  it('expanded(lines-1) hover(lines-3) medium(lines-2): [hover] [medium] [expanded]', () => {
    expect(
      resolveLook('expanded(lines-1) hover(lines-3) medium(lines-2)').props
        .layers,
    ).toStrictEqual([
      propsLayer([HOVER], { numberOfLines: 3 }),
      propsLayer([MEDIUM], { numberOfLines: 2 }),
      propsLayer([EXPANDED], { numberOfLines: 1 }),
    ]);
  });

  it('props layers follow R16 fewer-atoms-first too', () => {
    expect(
      resolveLook('dark(hover(lines-2)) hover(lines-3) lines-4').props.layers,
    ).toStrictEqual([
      propsLayer([], { numberOfLines: 4 }),
      propsLayer([HOVER], { numberOfLines: 3 }),
      propsLayer([HOVER, DARK], { numberOfLines: 2 }),
    ]);
  });
});

describe('section 6 and R16 criteria', () => {
  it('expanded(x) hover(x) medium(x): [hover] [medium] [expanded]', () => {
    expect(
      resolveLook('expanded(pad-8) hover(pad-6) medium(pad-4)').style.layers,
    ).toStrictEqual([
      layer([HOVER], PAD(24)),
      layer([MEDIUM], PAD(16)),
      layer([EXPANDED], PAD(32)),
    ]);
  });

  // R16.2: same number of atoms, screen range comes after any other atom type
  it('medium(x) hover(x): [hover] then [medium]', () => {
    expect(
      resolveLook('medium(bg-surface) hover(bg-raised)').style.layers,
    ).toStrictEqual([
      layer([HOVER], { backgroundColor: RAISED }),
      layer([MEDIUM], { backgroundColor: SURFACE }),
    ]);
  });

  // R16.1 beats R16.2: fewer atoms first even if it is a screen range
  it('medium(x) dark(hover(y)): fewer atoms first, [medium] then [hover, dark]', () => {
    expect(
      resolveLook('dark(hover(bg-raised)) medium(bg-surface)').style.layers,
    ).toStrictEqual([
      layer([MEDIUM], { backgroundColor: SURFACE }),
      layer([HOVER, DARK], { backgroundColor: RAISED }),
    ]);
  });

  // R16.3: written order among equals
  it('hover(x) press(x): written order', () => {
    expect(
      resolveLook('press(bg-surface) hover(bg-raised)').style.layers,
    ).toStrictEqual([
      layer([PRESS], { backgroundColor: SURFACE }),
      layer([HOVER], { backgroundColor: RAISED }),
    ]);
  });

  it('hover(x) press(y): written order, other way', () => {
    expect(
      resolveLook('hover(bg-raised) press(bg-surface)').style.layers,
    ).toStrictEqual([
      layer([HOVER], { backgroundColor: RAISED }),
      layer([PRESS], { backgroundColor: SURFACE }),
    ]);
  });

  it('the same input twice gives the same order (R3, R4)', () => {
    const look = 'expanded(pad-8) hover(pad-6) medium(pad-4) pad-2';
    expect(resolveLook(look)).toStrictEqual(resolveLook(look));
  });

  it('the IR survives a JSON round trip', () => {
    const ir = resolveLook('expanded(lines-1) hover(pad-6) medium(lines-2)');
    expect(JSON.parse(JSON.stringify(ir))).toStrictEqual(ir);
  });
});

// sintaxe.md D117 criterion (R-ordem independent of writing for unconditioned)
describe('same IR regardless of writing order (section 7 of the spec)', () => {
  it('hover(bg-raised) bg-primary == bg-primary hover(bg-raised)', () => {
    expect(resolveLook('hover(bg-raised) bg-primary')).toStrictEqual(
      resolveLook('bg-primary hover(bg-raised)'),
    );
  });

  it('dark(hover(pad-4)) == hover(dark(pad-4))', () => {
    expect(resolveLook('dark(hover(pad-4))')).toStrictEqual(
      resolveLook('hover(dark(pad-4))'),
    );
  });
});

// ---------------------------------------------------------------------------
// sintaxe.md 7.7, evaluated by a helper that lives in the test (R17).
// It is not production code: the real evaluator is task 044.
// ---------------------------------------------------------------------------
interface Context {
  readonly states?: readonly ('hover' | 'press' | 'focus' | 'disabled')[];
  readonly scheme?: 'light' | 'dark';
  readonly width?: number;
}

function holds(atom: ConditionAtom, ctx: Context): boolean {
  switch (atom.kind) {
    case 'state':
      return (ctx.states ?? []).includes(atom.state);
    case 'scheme':
      return (ctx.scheme ?? 'light') === atom.scheme;
    case 'screen':
      return (ctx.width ?? 0) >= atom.minWidth;
    case 'platform':
      return false; // not used in 7.7
  }
}

/** R17: layers whose condition holds, in list order; the later one wins. */
function apply<D extends object>(
  layers: readonly { when: Condition; declarations: D }[],
  ctx: Context,
): Partial<D> {
  const out: Record<string, unknown> = {};
  for (const l of layers) {
    if (l.when.every((a) => holds(a, ctx))) {
      Object.assign(out, l.declarations);
    }
  }
  return out as Partial<D>;
}

describe('sintaxe.md 7.7 (R41, D117, D136)', () => {
  const COMPACT: Context = { width: 400 };
  const MEDIUM_CTX: Context = { width: 600 };
  const WIDE: Context = { width: 900 };

  it.each<[string, Context, Declarations]>([
    // look                                   context                 winner
    ['bg-primary hover(bg-raised)', {}, { backgroundColor: PRIMARY }],
    [
      'bg-primary hover(bg-raised)',
      { states: ['hover'] },
      { backgroundColor: RAISED },
    ],
    [
      'hover(bg-raised) bg-primary',
      { states: ['hover'] },
      { backgroundColor: RAISED },
    ],
    ['pad-x-2 medium(pad-4)', COMPACT, { paddingLeft: 8, paddingRight: 8 }],
    ['pad-x-2 medium(pad-4)', MEDIUM_CTX, PAD(16)],
    [
      'dark(hover(bg-raised)) hover(bg-surface)',
      { states: ['hover'], scheme: 'dark' },
      { backgroundColor: RAISED },
    ],
    [
      'dark(hover(bg-raised)) hover(bg-surface)',
      { states: ['hover'] },
      { backgroundColor: SURFACE },
    ],
    ['expanded(pad-8) medium(pad-4)', WIDE, PAD(32)],
    ['medium(pad-4) expanded(pad-8)', WIDE, PAD(32)],
    [
      'hover(bg-raised) press(bg-primary-hover)',
      { states: ['hover', 'press'] },
      { backgroundColor: PRIMARY_HOVER },
    ],
    [
      'press(bg-primary-hover) hover(bg-raised)',
      { states: ['hover', 'press'] },
      { backgroundColor: RAISED },
    ],
    [
      'expanded(bg-primary) hover(bg-raised) medium(bg-surface)',
      { states: ['hover'], width: 900 },
      { backgroundColor: PRIMARY },
    ],
    [
      'hover(bg-raised) medium(bg-surface)',
      { states: ['hover'], width: 600 },
      { backgroundColor: SURFACE },
    ],
    [
      'medium(bg-surface) hover(bg-raised)',
      { states: ['hover'], width: 600 },
      { backgroundColor: SURFACE },
    ],
  ])('%s | %j', (look, ctx, expected) => {
    const result = resolveLook(look);
    expect(apply(result.style.layers, ctx)).toStrictEqual(expected);
    // "Nenhuma dessas disputas gera AW201"
    expect(result.diagnostics).toStrictEqual([]);
  });

  it('medium(lines-2) lines-4 | medium: props lines=2', () => {
    const result = resolveLook('medium(lines-2) lines-4');
    expect(apply(result.props.layers, MEDIUM_CTX)).toStrictEqual({
      numberOfLines: 2,
    });
    expect(apply(result.props.layers, COMPACT)).toStrictEqual({
      numberOfLines: 4,
    });
  });
});
