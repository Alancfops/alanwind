import { describe, expect, it } from 'vitest';
import { resolveLook } from '../src';

// Golden tests of the sizing vocabulary (task 024): w, h, size.
// Expected values come from the specs, written by hand:
// - funcionamento-interno.md R29 and section 5.7 (declarations)
// - sintaxe.md R17 to R19, R21, R54, R61, sections 3.3, 5.4, 7.1, 7.6
// - tema.md R13 (scale: N * 4, plus full and screen)

type Diag = readonly [code: string, start: number, end: number];

const FULL = { unit: 'percent', value: 100 } as const;
const SCREEN = { unit: 'screen' } as const;
const percent = (value: number) => ({ unit: 'percent', value }) as const;

const EMPTY_STYLE = { layers: [] };

function styleOf(look: string) {
  return resolveLook(look).style;
}

function diagsOf(look: string): Diag[] {
  return resolveLook(look).diagnostics.map((d) => [
    d.code,
    d.position.start,
    d.position.end,
  ]);
}

function base(declarations: object) {
  return { layers: [{ when: [], declarations }] };
}

// funcionamento-interno.md section 5.7 and sintaxe.md section 7.1
describe('sizing: IR declarations (R29, 5.7, 7.1)', () => {
  it.each<[string, object]>([
    ['w-full', { width: FULL }],
    ['h-full', { height: FULL }],
    ['w-screen', { width: SCREEN }],
    ['h-screen', { height: SCREEN }],
    ['w=137', { width: 137 }],
    ['w=10.5', { width: 10.5 }],
    ['w=50%', { width: percent(50) }],
    ['h=137', { height: 137 }],
    ['h=50%', { height: percent(50) }],
    ['h=10.5', { height: 10.5 }],
    ['size-10', { width: 40, height: 40 }],
    ['size-full', { width: FULL, height: FULL }],
    ['size-screen', { width: SCREEN, height: SCREEN }],
    ['size=137', { width: 137, height: 137 }],
    ['size=50%', { width: percent(50), height: percent(50) }],
    ['size=10.5', { width: 10.5, height: 10.5 }],
  ])('%s', (look, declarations) => {
    expect(styleOf(look)).toStrictEqual(base(declarations));
  });
});

// tema.md R13 and sintaxe.md 5.4: the scale is N * 4 (h-10 = 40)
describe('sizing: scale N * 4 (D98)', () => {
  it.each<[string, object]>([
    ['w-0', { width: 0 }],
    ['w-1', { width: 4 }],
    ['w-2', { width: 8 }],
    ['w-4', { width: 16 }],
    ['w-8', { width: 32 }],
    ['w-10', { width: 40 }],
    ['w-16', { width: 64 }],
    ['h-0', { height: 0 }],
    ['h-1', { height: 4 }],
    ['h-10', { height: 40 }],
    ['h-16', { height: 64 }],
    ['size-0', { width: 0, height: 0 }],
    ['size-1', { width: 4, height: 4 }],
    ['size-4', { width: 16, height: 16 }],
    ['size-16', { width: 64, height: 64 }],
  ])('%s', (look, declarations) => {
    expect(styleOf(look)).toStrictEqual(base(declarations));
  });
});

// R17, R18, R54: free values
describe('sizing: free values (R17, R18, R54)', () => {
  it.each<[string, object]>([
    ['w=0', { width: 0 }],
    ['w=0.5', { width: 0.5 }],
    ['w=1000', { width: 1000 }],
    ['w=100%', { width: percent(100) }],
    ['w=12.5%', { width: percent(12.5) }],
  ])('%s', (look, declarations) => {
    expect(styleOf(look)).toStrictEqual(base(declarations));
  });
});

// Spaces around and between classes are separators only (section 6)
describe('sizing: whitespace and combinations', () => {
  it.each<[string, object]>([
    ['  w-4  ', { width: 16 }],
    ['w-4\th-10', { width: 16, height: 40 }],
    ['w-full h-screen', { width: FULL, height: SCREEN }],
    ['w=137 h=50%', { width: 137, height: percent(50) }],
  ])('%j', (look, declarations) => {
    expect(styleOf(look)).toStrictEqual(base(declarations));
  });
});

// Variants (hover, dark, ...) are task 028 and conflicts are task 029: not here.
describe('sizing: diagnostics and props', () => {
  it('valid sizing produces no diagnostic and no props', () => {
    const result = resolveLook('w-full h-10 size=137');
    expect(result.diagnostics).toStrictEqual([]);
    expect(result.props).toStrictEqual({ layers: [] });
  });
});

// sintaxe.md 7.6 and R17/R18/R19/R54: errors give the empty IR plus one code
describe('sizing: errors (sintaxe 7.6)', () => {
  it.each<[string, Diag[]]>([
    // R19: negative is only allowed in margin
    ['w=-5', [['AW008', 0, 4]]],
    ['h=-5', [['AW008', 0, 4]]],
    ['size=-5', [['AW008', 0, 7]]],
    ['w=-0.5', [['AW008', 0, 6]]],
    // R18: no rem/em/vw/vh
    ['w=10rem', [['AW008', 0, 7]]],
    ['h=2em', [['AW008', 0, 5]]],
    ['size=50vw', [['AW008', 0, 9]]],
    ['w=50vh', [['AW008', 0, 6]]],
    // R54: decimal comma and leading dot
    ['w=10,5', [['AW008', 0, 6]]],
    ['w=.5', [['AW008', 0, 4]]],
    // value out of the scale (AW103)
    ['w-17', [['AW103', 0, 4]]],
    ['h-17', [['AW103', 0, 4]]],
    ['size-17', [['AW103', 0, 7]]],
    ['w-100', [['AW103', 0, 5]]],
    // R72: AW103 is only for an integer without leading zero
    ['w-017', [['AW101', 0, 5]]],
    ['w-00', [['AW101', 0, 4]]],
    ['w-1.5', [['AW101', 0, 5]]],
    // D188 item 8: hex is not a size value
    ['w=#fff', [['AW008', 0, 6]]],
    // unknown class (AW101)
    ['width-4', [['AW101', 0, 7]]],
    ['height-4', [['AW101', 0, 8]]],
    ['W-4', [['AW101', 0, 3]]],
    ['w_4', [['AW101', 0, 3]]],
    // missing value
    ['w=', [['AW007', 0, 2]]],
    ['h=', [['AW007', 0, 2]]],
    ['size=', [['AW007', 0, 5]]],
  ])('%s', (look, diags) => {
    expect(styleOf(look)).toStrictEqual(EMPTY_STYLE);
    expect(diagsOf(look)).toStrictEqual(diags);
  });

  // R71: same class with the nearest scale value (0 to 16)
  it.each<[string, string]>([
    ['w-17', 'w-16'],
    ['h-17', 'h-16'],
    ['size-17', 'size-16'],
    ['w-100', 'w-16'],
  ])('AW103 on %s suggests %s', (look, suggestion) => {
    const [diag, ...rest] = resolveLook(look).diagnostics;
    expect(rest).toStrictEqual([]);
    expect(diag?.code).toBe('AW103');
    expect(diag?.suggestion).toBe(suggestion);
  });

  it('a bad class does not discard the good ones', () => {
    expect(styleOf('w-4 w-17')).toStrictEqual(base({ width: 16 }));
    expect(diagsOf('w-4 w-17')).toStrictEqual([['AW103', 4, 8]]);
  });
});
