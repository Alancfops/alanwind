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

// Task 037, docs/specs/sintaxe.md R77 (D202): the AW301 message shows the whole
// cycle, starting and ending at the diagnosed shortcut. Only the tail
// `: {cycle}.` is checked (the rest of the sentence is not a contract, R40).
const aw301 = (define: Define) => {
  const found = new Map<string, string>();
  for (const d of validateShortcuts(define).diagnostics) {
    if (d.code === 'AW301' && d.origin?.shortcut !== undefined) {
      found.set(d.origin.shortcut, d.message);
    }
  }
  return found;
};

const expectCycleTail = (message: string | undefined, cycle: string) => {
  const tail = `: ${cycle}.`;
  expect(message?.slice(-tail.length)).toBe(tail);
};

describe('AW301 message shows the whole cycle (R77, D202)', () => {
  it.each<[string, Define, Record<string, string>]>([
    // task 037 / tema.md 7.3
    ['cycle of 2', { a: 'b', b: 'a' }, { a: 'a -> b -> a', b: 'b -> a -> b' }],
    // R77 own example, each shortcut in its rotation
    [
      'cycle of 3',
      { a: 'b pad-2', b: 'c', c: 'a' },
      { a: 'a -> b -> c -> a', b: 'b -> c -> a -> b', c: 'c -> a -> b -> c' },
    ],
    // R77: a shortcut that uses itself gives `a -> a`
    ['self reference', { a: 'a' }, { a: 'a -> a' }],
    // R44 + R77: a shortcut inside a variant counts
    ['self reference in variant', { a: 'hover(a)' }, { a: 'a -> a' }],
    [
      'cycle through a variant',
      { a: 'hover(b)', b: 'a' },
      { a: 'a -> b -> a', b: 'b -> a -> b' },
    ],
    // R77: plain classes are not part of the cycle
    [
      'plain class before the shortcut',
      { a: 'pad-2 b', b: 'a' },
      { a: 'a -> b -> a', b: 'b -> a -> b' },
    ],
  ])('%j', (_name, define, expected) => {
    const found = aw301(define);
    expect([...found.keys()].sort()).toStrictEqual(
      Object.keys(expected).sort(),
    );
    for (const [name, cycle] of Object.entries(expected)) {
      expectCycleTail(found.get(name), cycle);
    }
  });

  // Decision in task 034: a shortcut outside the cycle that uses a shortcut
  // of the cycle stays valid on load, with no AW301 (task 037, "Casos").
  it.each<[string, Define, Record<string, string>]>([
    [
      'outside shortcut using a cycle shortcut',
      { a: 'b', b: 'a', d: 'a pad-4' },
      { a: 'a -> b -> a', b: 'b -> a -> b' },
    ],
    [
      'outside shortcut using a self cycle',
      { a: 'a', d: 'a' },
      { a: 'a -> a' },
    ],
  ])('%j', (_name, define, expected) => {
    const result = validateShortcuts(define);
    const found = aw301(define);
    expect([...found.keys()].sort()).toStrictEqual(
      Object.keys(expected).sort(),
    );
    for (const [name, cycle] of Object.entries(expected)) {
      expectCycleTail(found.get(name), cycle);
    }
    expect([...result.shortcuts.keys()]).toStrictEqual(['d']);
    for (const message of found.values()) {
      expect(message).not.toMatch(/\bd\b/);
    }
  });

  it('long cycle of 200: s0 and s5 each start and end at themselves', () => {
    const define = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [`s${i}`, `s${(i + 1) % 200}`]),
    );
    const names = Array.from({ length: 200 }, (_, i) => `s${i}`);
    const from0 = [...names, 's0'].join(' -> ');
    const from5 = [...names.slice(5), ...names.slice(0, 5), 's5'].join(' -> ');
    expect(from0.split(' -> ')).toHaveLength(201);
    const found = aw301(define);
    expect(found.size).toBe(200);
    expectCycleTail(found.get('s0'), from0);
    expectCycleTail(found.get('s5'), from5);
  });

  // R77 does not say which cycle to show when a shortcut is in more than one
  // (open question in the task): only check the shape of the message.
  it('shortcut in two cycles: a valid cycle starting and ending at a', () => {
    const define: Define = { a: 'b c', b: 'a', c: 'a' };
    const uses: Record<string, string[]> = {
      a: ['b', 'c'],
      b: ['a'],
      c: ['a'],
    };
    const message = aw301(define).get('a') ?? '';
    const tail = message.slice(message.lastIndexOf(': ') + 2);
    expect(tail.endsWith('.')).toBe(true);
    const path = tail.slice(0, -1).split(' -> ');
    expect(path[0]).toBe('a');
    expect(path[path.length - 1]).toBe('a');
    expect(path.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i] as string;
      const to = path[i + 1] as string;
      expect(uses[from]).toContain(to);
    }
  });
});
