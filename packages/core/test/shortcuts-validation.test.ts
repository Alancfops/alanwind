import { describe, expect, it } from 'vitest';
import { validateShortcuts } from '../src';

// Black-box golden tests for task 034. Expected values come from
// docs/specs/tema.md (R25, R26, R32, section 7.3, section 8) and
// docs/specs/sintaxe.md (R44, R64, section 6), D144.
//
// Assumed API (the task names no symbol): validateShortcuts(define) returns
// { shortcuts, diagnostics }; `shortcuts` is a Map keyed by the valid names and
// each diagnostic carries `code` and `origin: { shortcut, position }`.
// The exact `position` values are not fixed by the spec yet: not compared.

type Define = Record<string, string>;

const run = (define: Define) => {
  const result = validateShortcuts(define);
  return {
    valid: [...result.shortcuts.keys()].sort(),
    codes: result.diagnostics.map((d) => d.code),
    named: result.diagnostics.map((d) => [d.code, d.origin?.shortcut]),
    diagnostics: result.diagnostics,
  };
};

// tema.md section 7.3, "valid" rows
describe('valid shortcuts', () => {
  it.each<[string, Define, string[]]>([
    ['simple', { btn: 'bg-primary pad-4' }, ['btn']],
    [
      'variant inside shortcut',
      { btn: 'bg-primary hover(bg-primary-hover)' },
      ['btn'],
    ],
    ['shortcut using another', { a: 'pad-4', b: 'a round-md' }, ['a', 'b']],
    [
      'lowercase, digits and hyphen',
      { 'card-title': 'type-lg', 'btn-2': 'pad-4' },
      ['btn-2', 'card-title'],
    ],
    ['empty define', {}, []],
    // R24: shortcut inside a variant
    ['shortcut inside variant', { a: 'pad-4', b: 'hover(a)' }, ['a', 'b']],
    // acyclic chain and diamond are not cycles
    ['chain', { a: 'pad-4', b: 'a', c: 'b' }, ['a', 'b', 'c']],
    ['diamond', { a: 'pad-4', b: 'a', c: 'a b' }, ['a', 'b', 'c']],
    // R32: hyphen anywhere after the first letter
    ['trailing hyphen', { 'btn-': 'pad-4' }, ['btn-']],
    // tema.md section 8: unknown class inside is accepted here
    ['unknown class inside', { x: 'bg-banana' }, ['x']],
  ])('%s', (_name, define, expected) => {
    const r = run(define);
    expect(r.codes).toStrictEqual([]);
    expect(r.valid).toStrictEqual(expected);
  });
});

// tema.md section 7.3 and R25: AW301
describe('cycles (AW301)', () => {
  it.each<[string, Define, string[]]>([
    ['mutual', { a: 'b', b: 'a' }, ['a', 'b']],
    ['self', { a: 'a' }, ['a']],
    ['indirect', { a: 'b pad-2', b: 'c', c: 'a' }, ['a', 'b', 'c']],
    ['self through variant', { a: 'hover(a)' }, ['a']],
    ['mutual through variant', { a: 'hover(b)', b: 'a' }, ['a', 'b']],
  ])('%s', (_name, define, members) => {
    const r = run(define);
    expect(r.valid).toStrictEqual([]);
    expect(new Set(r.codes)).toStrictEqual(new Set(['AW301']));
    expect([...new Set(r.named.map(([, name]) => name))].sort()).toStrictEqual(
      members,
    );
  });
});

// tema.md section 7.3 and R26: AW302
describe('collisions (AW302)', () => {
  it.each<[string, Define, string]>([
    ['native class row', { row: 'pad-4' }, 'row'],
    ['native class pad-4', { 'pad-4': 'row' }, 'pad-4'],
    ['variant hover', { hover: 'pad-4' }, 'hover'],
    ['variant dark', { dark: 'pad-4' }, 'dark'],
    ['variant medium', { medium: 'pad-4' }, 'medium'],
    ['native class bg-primary', { 'bg-primary': 'pad-4' }, 'bg-primary'],
  ])('%s', (_name, define, name) => {
    const r = run(define);
    expect(r.valid).toStrictEqual([]);
    expect(r.named).toStrictEqual([['AW302', name]]);
  });
});

// tema.md section 7.3, R32, R64: AW304
describe('name format (AW304)', () => {
  it.each<[string, string]>([
    ['uppercase first', 'Btn'],
    ['uppercase inside', 'bTn'],
    ['starts with digit', '2btn'],
    ['starts with hyphen', '-btn'],
    ['underscore', 'btn_x'],
    ['space', 'my btn'],
    ['dot', 'btn.x'],
    ['accented letter', 'btão'],
    ['empty name', ''],
  ])('%s', (_name, shortcut) => {
    const r = run({ [shortcut]: 'pad-4' });
    expect(r.valid).toStrictEqual([]);
    expect(r.named).toStrictEqual([['AW304', shortcut]]);
  });
});

// tema.md R25/R26/R32 + D144: the faulty one is dropped, the others stay
describe('discard and isolation (D144)', () => {
  it.each<[string, Define, string[], string[]]>([
    ['collision', { row: 'pad-4', btn: 'bg-primary' }, ['btn'], ['AW302']],
    ['format', { Btn: 'pad-4', btn: 'bg-primary' }, ['btn'], ['AW304']],
    ['cycle', { a: 'b', b: 'a', c: 'pad-4' }, ['c'], ['AW301', 'AW301']],
    ['self cycle', { a: 'a', ok: 'pad-4' }, ['ok'], ['AW301']],
    // orchestration decision: only using a discarded shortcut is not an error
    // here (it fails at expansion, task 035)
    ['uses a cyclic shortcut', { a: 'a', d: 'a pad-4' }, ['d'], ['AW301']],
    ['uses a collided name', { row: 'pad-4', d: 'row' }, ['d'], ['AW302']],
    [
      'three kinds at once',
      { row: 'pad-4', Btn: 'pad-4', a: 'a', ok: 'pad-4' },
      ['ok'],
      ['AW301', 'AW302', 'AW304'],
    ],
  ])('%s', (_name, define, valid, codes) => {
    const r = run(define);
    expect(r.valid).toStrictEqual(valid);
    expect([...r.codes].sort()).toStrictEqual(codes);
  });
});

// tema.md R25: the diagnostic carries shortcut name and a position
describe('diagnostic shape (D144, D135)', () => {
  it.each<[string, Define, string]>([
    ['AW301', { a: 'a' }, 'a'],
    ['AW302', { row: 'pad-4' }, 'row'],
    ['AW304', { Btn: 'pad-4' }, 'Btn'],
  ])(
    '%s has code, error severity, origin with name and position',
    (code, define, name) => {
      const [d] = run(define).diagnostics;
      expect(d?.code).toBe(code);
      expect(d?.severity).toBe('error');
      expect(d?.origin?.shortcut).toBe(name);
      const pos = d?.origin?.position;
      expect(typeof pos?.start).toBe('number');
      expect(typeof pos?.end).toBe('number');
      expect(pos?.start).toBeLessThanOrEqual(pos?.end ?? -1);
    },
  );

  it('AW301 position points inside the shortcut text', () => {
    // R25: "posicao dentro do texto dele"
    const text = 'b pad-2';
    const ds = run({ a: text, b: 'c', c: 'a' }).diagnostics.filter(
      (d) => d.origin?.shortcut === 'a',
    );
    expect(ds).toHaveLength(1);
    const pos = ds[0]?.origin?.position;
    expect(pos?.start).toBeGreaterThanOrEqual(0);
    expect(pos?.end).toBeLessThanOrEqual(text.length);
  });
});

// tema.md section 5.9, 8 and the task: the function never throws
describe('never throws', () => {
  it.each<[string, Define]>([
    ['empty value', { a: '' }],
    ['blank value', { a: '   ' }],
    ['unbalanced parenthesis', { a: 'hover(' }],
    ['extra closing parenthesis', { a: 'pad-4)' }],
    ['deep nesting', { a: 'hover(dark(medium(hover(pad-4))))' }],
    ['inherited object names', { constructor: 'pad-4', toString: 'pad-4' }],
    ['__proto__ name', JSON.parse('{"__proto__": "pad-4"}') as Define],
    [
      'long cycle',
      Object.fromEntries(
        Array.from({ length: 200 }, (_, i) => [`s${i}`, `s${(i + 1) % 200}`]),
      ),
    ],
    [
      'long chain',
      Object.fromEntries(
        Array.from({ length: 2000 }, (_, i) => [
          `s${i}`,
          i === 0 ? 'pad-4' : `s${i - 1}`,
        ]),
      ),
    ],
  ])('%s', (_name, define) => {
    expect(() => validateShortcuts(define)).not.toThrow();
  });

  it('long cycle: all 200 are AW301 and none valid', () => {
    const define = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [`s${i}`, `s${(i + 1) % 200}`]),
    );
    const r = run(define);
    expect(r.valid).toStrictEqual([]);
    expect(r.codes).toHaveLength(200);
    expect(new Set(r.codes)).toStrictEqual(new Set(['AW301']));
  });

  it('long chain without cycle: all valid', () => {
    const define = Object.fromEntries(
      Array.from({ length: 2000 }, (_, i) => [
        `s${i}`,
        i === 0 ? 'pad-4' : `s${i - 1}`,
      ]),
    );
    const r = run(define);
    expect(r.codes).toStrictEqual([]);
    expect(r.valid).toHaveLength(2000);
  });

  it('does not mutate the input', () => {
    const define = Object.freeze({ a: 'b', b: 'a', c: 'pad-4' });
    expect(() => validateShortcuts(define)).not.toThrow();
    expect(define).toStrictEqual({ a: 'b', b: 'a', c: 'pad-4' });
  });
});
