import { describe, expect, it } from 'vitest';
import type { Condition, ConditionAtom, StyleLayer } from '../src';
import { resolveLook } from '../src';

// Golden tests of the variants (task 028). Expected values are written by hand
// from the spec, never taken from the implementation:
// - docs/specs/sintaxe.md R7 to R16, R50, R51, R53, sections 5.1, 7.3, 7.6
// - docs/specs/funcionamento-interno.md R13, R14, R18 to R21, R44, 5.3, 5.9
//
// Layer ORDER is not asserted: forming and ordering the layers belongs to
// task 033 (R16), and `assembleLayers` is provisional. Each test compares the
// layers as a set (sorted by their JSON), so what is checked here is that every
// declaration comes out under the right canonical condition.

type Diag = readonly [code: string, start: number, end: number];
type Declarations = StyleLayer['declarations'];

// ---------------------------------------------------------------------------
// Atoms of the IR (funcionamento-interno.md R18 to R20, section 4)
// ---------------------------------------------------------------------------
const HOVER: ConditionAtom = { kind: 'state', state: 'hover' };
const PRESS: ConditionAtom = { kind: 'state', state: 'press' };
const FOCUS: ConditionAtom = { kind: 'state', state: 'focus' };
const DISABLED: ConditionAtom = { kind: 'state', state: 'disabled' };
const DARK: ConditionAtom = { kind: 'scheme', scheme: 'dark' };
const LIGHT: ConditionAtom = { kind: 'scheme', scheme: 'light' };
const IOS: ConditionAtom = { kind: 'platform', platform: 'ios' };
const ANDROID: ConditionAtom = { kind: 'platform', platform: 'android' };
const WEB: ConditionAtom = { kind: 'platform', platform: 'web' };
const NATIVE: ConditionAtom = { kind: 'platform', platform: 'native' };
// R18: minWidth 600 and 840 (D94), filled in by the core.
const MEDIUM: ConditionAtom = { kind: 'screen', from: 'medium', minWidth: 600 };
const EXPANDED: ConditionAtom = {
  kind: 'screen',
  from: 'expanded',
  minWidth: 840,
};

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

function layer(when: Condition, declarations: Declarations): StyleLayer {
  return { when, declarations };
}

const byJson = (a: StyleLayer, b: StyleLayer) =>
  JSON.stringify(a) < JSON.stringify(b) ? -1 : 1;

/** Style layers of a look, order-insensitive (see the header note). */
function layersOf(look: string): StyleLayer[] {
  return [...resolveLook(look).style.layers].sort(byJson);
}

function expectLayers(look: string, expected: StyleLayer[]) {
  expect(layersOf(look)).toStrictEqual([...expected].sort(byJson));
}

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

// ---------------------------------------------------------------------------
// sintaxe.md 5.1, R8, R13, R14: the condition of each of the 12 variants
// ---------------------------------------------------------------------------
describe('each variant alone (sintaxe.md 5.1, R8)', () => {
  it.each<[string, ConditionAtom]>([
    ['hover(pad-4)', HOVER],
    ['press(pad-4)', PRESS],
    ['focus(pad-4)', FOCUS],
    ['disabled(pad-4)', DISABLED],
    ['dark(pad-4)', DARK],
    ['light(pad-4)', LIGHT],
    ['ios(pad-4)', IOS],
    ['android(pad-4)', ANDROID],
    ['web(pad-4)', WEB],
    ['native(pad-4)', NATIVE],
    ['medium(pad-4)', MEDIUM], // minWidth 600 (R18, D94)
    ['expanded(pad-4)', EXPANDED], // minWidth 840 (R18, D94)
  ])('%s', (look, atom) => {
    expect(resolveLook(look)).toStrictEqual({
      style: { layers: [layer([atom], PAD(16))] },
      props: { layers: [] },
      diagnostics: [],
    });
  });
});

// sintaxe.md 7.3 (rows with a single variant)
describe('variant with its own content (sintaxe.md 7.3)', () => {
  it.each<[string, ConditionAtom, Declarations]>([
    ['hover(bg-raised)', HOVER, { backgroundColor: T('#FFFFFF', '#28282D') }],
    ['press(opacity-75)', PRESS, { opacity: 0.75 }],
    ['focus(border-focus)', FOCUS, { borderColor: T('#2563EB', '#8AB4FF') }],
    ['disabled(opacity-50)', DISABLED, { opacity: 0.5 }],
    ['native(pad-4)', NATIVE, PAD(16)],
    ['web(row)', WEB, { flexDirection: 'row' }],
    [
      'hover(  bg-raised  )',
      HOVER,
      { backgroundColor: T('#FFFFFF', '#28282D') },
    ],
  ])('%s', (look, atom, declarations) => {
    expect(resolveLook(look)).toStrictEqual({
      style: { layers: [layer([atom], declarations)] },
      props: { layers: [] },
      diagnostics: [],
    });
  });

  // 7.3: `ios(pad-6) android(pad-4)`, two occurrences, two layers
  it('ios(pad-6) android(pad-4)', () => {
    expectLayers('ios(pad-6) android(pad-4)', [
      layer([IOS], PAD(24)),
      layer([ANDROID], PAD(16)),
    ]);
    expect(diagsOf('ios(pad-6) android(pad-4)')).toStrictEqual([]);
  });

  // 7.3: `col medium(row)`
  it('col medium(row)', () => {
    expectLayers('col medium(row)', [
      layer([], { flexDirection: 'column' }),
      layer([MEDIUM], { flexDirection: 'row' }),
    ]);
  });

  // 7.3: `medium(pad-4) expanded(pad-8)`; also 5.4 of funcionamento-interno
  it('medium(pad-4) expanded(pad-8)', () => {
    expectLayers('medium(pad-4) expanded(pad-8)', [
      layer([MEDIUM], PAD(16)),
      layer([EXPANDED], PAD(32)),
    ]);
  });

  // 7.3: base item and variant items, each under its own condition
  it('bg-primary hover(bg-primary-hover) press(bg-primary-hover)', () => {
    const look = 'bg-primary hover(bg-primary-hover) press(bg-primary-hover)';
    expectLayers(look, [
      layer([], { backgroundColor: T('#2563EB', '#8AB4FF') }),
      layer([HOVER], { backgroundColor: T('#1D4FD8', '#A6C6FF') }),
      layer([PRESS], { backgroundColor: T('#1D4FD8', '#A6C6FF') }),
    ]);
    expect(diagsOf(look)).toStrictEqual([]);
  });

  // funcionamento-interno.md 5.3 / R15: no fusion of equal conditions
  it('hover(bg-raised) press(bg-surface) hover(pad-4) keeps 3 layers', () => {
    const look = 'hover(bg-raised) press(bg-surface) hover(pad-4)';
    expectLayers(look, [
      layer([HOVER], { backgroundColor: T('#FFFFFF', '#28282D') }),
      layer([PRESS], { backgroundColor: T('#FFFFFF', '#1E1E22') }),
      layer([HOVER], PAD(16)),
    ]);
    expect(diagsOf(look)).toStrictEqual([]);
  });
});

// ---------------------------------------------------------------------------
// R13, R14 / R11: nesting adds atoms, in any written order, canonical order
// ---------------------------------------------------------------------------
describe('nesting and canonical order (R11, R13, R14, D86, D140)', () => {
  it.each<[string, Condition]>([
    ['dark(hover(bg-raised))', [HOVER, DARK]],
    ['hover(dark(bg-raised))', [HOVER, DARK]],
    ['press(hover(bg-raised))', [HOVER, PRESS]],
    ['hover(press(bg-raised))', [HOVER, PRESS]],
    ['focus(disabled(bg-raised))', [FOCUS, DISABLED]],
    ['disabled(focus(bg-raised))', [FOCUS, DISABLED]],
    ['medium(dark(bg-raised))', [DARK, MEDIUM]],
    ['dark(medium(bg-raised))', [DARK, MEDIUM]],
    ['ios(dark(bg-raised))', [DARK, IOS]],
    ['dark(ios(bg-raised))', [DARK, IOS]],
    ['expanded(web(bg-raised))', [WEB, EXPANDED]],
    ['web(expanded(bg-raised))', [WEB, EXPANDED]],
    ['hover(medium(bg-raised))', [HOVER, MEDIUM]],
    ['native(dark(ios(bg-raised)))', [DARK, IOS]], // ios implies native (R53)
    ['expanded(medium(dark(bg-raised)))', [DARK, EXPANDED]],
  ])('%s', (look, when) => {
    expect(resolveLook(look)).toStrictEqual({
      style: {
        layers: [layer(when, { backgroundColor: T('#FFFFFF', '#28282D') })],
      },
      props: { layers: [] },
      diagnostics: [],
    });
  });

  // sintaxe.md 7.3: `medium(pad-x-4 hover(bg-raised))`
  it('medium(pad-x-4 hover(bg-raised))', () => {
    const look = 'medium(pad-x-4 hover(bg-raised))';
    expectLayers(look, [
      layer([MEDIUM], { paddingLeft: 16, paddingRight: 16 }),
      layer([HOVER, MEDIUM], { backgroundColor: T('#FFFFFF', '#28282D') }),
    ]);
    expect(diagsOf(look)).toStrictEqual([]);
  });

  // funcionamento-interno.md 5.3: same IR in both nesting orders
  it('bg-primary dark(hover(bg-primary-hover)) equals the hover(dark()) form', () => {
    const a = resolveLook('bg-primary dark(hover(bg-primary-hover))');
    const b = resolveLook('bg-primary hover(dark(bg-primary-hover))');
    expect(a).toStrictEqual(b);
    expectLayers('bg-primary dark(hover(bg-primary-hover))', [
      layer([], { backgroundColor: T('#2563EB', '#8AB4FF') }),
      layer([HOVER, DARK], { backgroundColor: T('#1D4FD8', '#A6C6FF') }),
    ]);
  });

  it('seven compatible variants, nested in table order and reversed', () => {
    const when: Condition = [HOVER, PRESS, FOCUS, DISABLED, DARK, IOS, MEDIUM];
    const inOrder = 'hover(press(focus(disabled(dark(ios(medium(pad-4)))))))';
    const reversed = 'medium(ios(dark(disabled(focus(press(hover(pad-4)))))))';
    for (const look of [inOrder, reversed]) {
      expect(resolveLook(look)).toStrictEqual({
        style: { layers: [layer(when, PAD(16))] },
        props: { layers: [] },
        diagnostics: [],
      });
    }
  });

  it('two items inside the nested variant share one layer', () => {
    expectLayers('dark(hover(pad-4 bg-raised))', [
      layer([HOVER, DARK], {
        ...PAD(16),
        backgroundColor: T('#FFFFFF', '#28282D'),
      }),
    ]);
  });
});

// ---------------------------------------------------------------------------
// R53 / funcionamento-interno R44: silent simplification
// ---------------------------------------------------------------------------
describe('redundant conditions are simplified silently (R53, R44, D135)', () => {
  it.each<[string, Declarations, Condition]>([
    ['ios(native(row))', { flexDirection: 'row' }, [IOS]], // 7.3
    ['medium(expanded(pad-4))', PAD(16), [EXPANDED]], // 7.3
    ['dark(dark(pad-4))', PAD(16), [DARK]], // R53
    ['native(ios(pad-4))', PAD(16), [IOS]], // order of writing does not matter
    ['native(android(pad-4))', PAD(16), [ANDROID]],
    ['expanded(medium(pad-4))', PAD(16), [EXPANDED]],
    ['hover(hover(pad-4))', PAD(16), [HOVER]],
    ['medium(medium(pad-4))', PAD(16), [MEDIUM]],
    ['native(native(pad-4))', PAD(16), [NATIVE]],
    ['web(web(pad-4))', PAD(16), [WEB]],
    ['hover(dark(hover(pad-4)))', PAD(16), [HOVER, DARK]],
    ['dark(ios(native(pad-4)))', PAD(16), [DARK, IOS]],
    ['medium(hover(expanded(pad-4)))', PAD(16), [HOVER, EXPANDED]],
  ])('%s', (look, declarations, when) => {
    expect(resolveLook(look)).toStrictEqual({
      style: { layers: [layer(when, declarations)] },
      props: { layers: [] },
      diagnostics: [],
    });
  });

  it('very deep repetition of the same variant still gives [dark]', () => {
    const look = `${'dark('.repeat(60)}pad-4${')'.repeat(60)}`;
    expect(resolveLook(look)).toStrictEqual({
      style: { layers: [layer([DARK], PAD(16))] },
      props: { layers: [] },
      diagnostics: [],
    });
  });
});

// ---------------------------------------------------------------------------
// R15 / R44 / D138: impossible conditions are dropped, with AW202 (warning)
// ---------------------------------------------------------------------------
describe('impossible conditions (R15, R44, D127, D138)', () => {
  // The position is the innermost variant (sintaxe.md, rules of diagnostics).
  it.each<[string, Diag]>([
    ['dark(light(bg-raised))', ['AW202', 5, 21]], // 7.3
    ['ios(web(row))', ['AW202', 4, 12]], // 7.3
    ['light(dark(pad-4))', ['AW202', 6, 17]],
    ['ios(android(row))', ['AW202', 4, 16]],
    ['android(ios(row))', ['AW202', 8, 16]],
    ['android(web(row))', ['AW202', 8, 16]],
    ['web(ios(row))', ['AW202', 4, 12]],
    ['native(web(row))', ['AW202', 7, 15]], // native with web (R15)
    ['web(native(row))', ['AW202', 4, 15]],
    ['hover(dark(light(row)))', ['AW202', 11, 21]], // innermost is light(...)
    ['dark(hover(light(row)))', ['AW202', 11, 21]],
  ])('%s drops the layer and reports the warning', (look, diag) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([]);
    expect(result.props.layers).toStrictEqual([]);
    expect(diagsOf(look)).toStrictEqual([diag]);
    expect(result.diagnostics[0]?.severity).toBe('warning');
  });

  it('the rest of the look keeps working', () => {
    const look = 'pad-4 dark(light(row))';
    expect(layersOf(look)).toStrictEqual([layer([], PAD(16))]);
    expect(diagsOf(look)).toStrictEqual([['AW202', 11, 21]]);
  });

  it('a possible variant next to an impossible one survives', () => {
    const look = 'hover(pad-4) dark(light(row))';
    expect(layersOf(look)).toStrictEqual([layer([HOVER], PAD(16))]);
    expect(diagsOf(look)).toStrictEqual([['AW202', 18, 28]]);
  });

  it('two impossible variants give two warnings, in order', () => {
    expect(diagsOf('ios(web(row)) dark(light(row))')).toStrictEqual([
      ['AW202', 4, 12],
      ['AW202', 19, 29],
    ]);
  });
});

// ---------------------------------------------------------------------------
// R8, R9, R10, R16, R50, R51: unknown variant names
// ---------------------------------------------------------------------------
describe('unknown variants (R8 to R10, R50, R51, D61, D78)', () => {
  it.each<[string, Diag]>([
    ['hoover(pad-2)', ['AW004', 0, 13]], // 7.6
    ['compact(row)', ['AW004', 0, 12]], // 7.6, R9
    ['motion-safe(pad-2)', ['AW004', 0, 18]], // 7.6, R10
  ])('%s drops the whole variant', (look, diag) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([]);
    expect(diagsOf(look)).toStrictEqual([diag]);
    expect(result.diagnostics[0]?.severity).toBe('error');
  });

  // R51: closest candidate within 2 edits; Damerau transposition counts 1
  it.each<[string, string]>([
    ['hoover(pad-2)', 'hover'], // 7.6
    ['dak(pad-2)', 'dark'],
    ['meduim(pad-2)', 'medium'], // adjacent swap = 1 edit
    ['presss(pad-2)', 'press'],
  ])('%s suggests %s', (look, suggestion) => {
    expect(resolveLook(look).diagnostics[0]?.suggestion).toBe(suggestion);
  });

  // R51: no candidate within 2 edits means no suggestion
  it.each(['compact(row)', 'motion-safe(pad-2)'])(
    '%s has no suggestion',
    (look) => {
      expect(resolveLook(look).diagnostics[0]?.suggestion).toBeUndefined();
    },
  );

  // funcionamento-interno.md 5.9
  it('pad-4 compact(row) keeps pad-4 and reports [6,18)', () => {
    const result = resolveLook('pad-4 compact(row)');
    expect(result.style.layers).toStrictEqual([layer([], PAD(16))]);
    expect(diagsOf('pad-4 compact(row)')).toStrictEqual([['AW004', 6, 18]]);
  });

  // R50: unknown variant is dropped entire, with its content
  it('the content of an unknown variant never leaks out', () => {
    expect(layersOf('compact(pad-2 bg-raised) pad-4')).toStrictEqual([
      layer([], PAD(16)),
    ]);
  });

  it('an unknown variant inside a valid one drops only the inner one', () => {
    const look = 'hover(hoover(pad-2) bg-raised)';
    expect(layersOf(look)).toStrictEqual([
      layer([HOVER], { backgroundColor: T('#FFFFFF', '#28282D') }),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW004', 6, 19]]);
  });

  it('a valid variant holding only an unknown variant has no layer (R15)', () => {
    const result = resolveLook('hover(hoover(pad-2))');
    expect(result.style.layers).toStrictEqual([]);
    expect(diagsOf('hover(hoover(pad-2))')).toStrictEqual([['AW004', 6, 19]]);
  });

  // R50: other items of the same variant keep working
  it('hover(bg-banana pad-2): only the bad token is dropped', () => {
    const look = 'hover(bg-banana pad-2)';
    expect(layersOf(look)).toStrictEqual([layer([HOVER], PAD(8))]);
    expect(diagsOf(look)).toStrictEqual([['AW102', 6, 15]]);
  });

  // sintaxe.md 7.6
  it('pad-4 hover(bg-banana pad-2) bg-primary', () => {
    const look = 'pad-4 hover(bg-banana pad-2) bg-primary';
    expectLayers(look, [
      layer([], { ...PAD(16), backgroundColor: T('#2563EB', '#8AB4FF') }),
      layer([HOVER], PAD(8)),
    ]);
    expect(diagsOf(look)).toStrictEqual([['AW102', 12, 21]]);
  });

  it('several unknown variants: one diagnostic each, ordered by position', () => {
    expect(diagsOf('hoover(pad-2) compact(row)')).toStrictEqual([
      ['AW004', 0, 13],
      ['AW004', 14, 26],
    ]);
  });
});

// ---------------------------------------------------------------------------
// Never throws, never blanks the style (R47, R46)
// ---------------------------------------------------------------------------
describe('discarded variant reports only itself (R76, D200)', () => {
  it.each<[string, Diag, string | undefined]>([
    ['hoover(bg-banana)', ['AW004', 0, 17], 'hover'],
    ['dark(light(bg-banana))', ['AW202', 5, 21], undefined],
  ])('%s', (look, diag, suggestion) => {
    const result = resolveLook(look);
    expect(result.style.layers).toStrictEqual([]);
    expect(diagsOf(look)).toStrictEqual([diag]);
    expect(result.diagnostics[0]?.suggestion).toBe(suggestion);
  });
});

describe('robustness around variants (R47)', () => {
  it.each([
    'hover(dark(light(ios(web(native(medium(expanded(pad-4))))))))',
    'dark(light(dark(light(pad-4))))',
    'ios(android(web(native(row))))',
    'hover(hover(hover(hover(hover(hover(pad-4))))))',
  ])('%s does not throw', (look) => {
    expect(() => resolveLook(look)).not.toThrow();
  });

  it('the same input gives the same output (determinism)', () => {
    const look = 'bg-primary dark(hover(bg-primary-hover)) ios(web(row))';
    expect(resolveLook(look)).toStrictEqual(resolveLook(look));
  });
});
