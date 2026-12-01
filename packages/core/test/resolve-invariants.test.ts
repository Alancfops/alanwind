import { describe, expect, it } from 'vitest';
import { defaultTheme, resolveLook } from '../src';

// Invariants of funcionamento-interno.md section 7 (R2, R3, R4, R7, R15, R38,
// R39, R41, R42), checked on hand-picked tricky strings and on strings from a
// seeded generator (deterministic, so a failure reproduces).

const TRICKY = [
  '',
  ' ',
  '(',
  ')',
  '()',
  '((((',
  '))))',
  '=',
  '==',
  'a=',
  '=a',
  'a=b=c',
  'hover',
  'hover(',
  'hover()',
  'hover(hover(hover(hover(hover(hover(hover(hover(x))))))))',
  'hover(dark(medium(large(x))))',
  'hover(x',
  'x)',
  'hover(x))',
  'hover(x)y',
  'hover:x',
  'dark:hover:x',
  'w=-',
  'w=--5',
  'w=#',
  'w=#12',
  'bg=#zzzzzz',
  'bg=#e11d48/',
  'bg=/50',
  '/',
  '-',
  '--',
  'pad-',
  'pad--4',
  'Pad-4',
  'PAD',
  'pad_4',
  'a'.repeat(5000),
  `hover(${'x '.repeat(500)})`,
  '('.repeat(300) + ')'.repeat(300),
  'ação ñ 日本語',
  '😀 hover(😀)',
  '\u0000 \u0001',
  '\t\n\r x \t',
  ' x  y   z ',
  'x y',
  '\\',
  '"\'`',
  '{}[]<>',
  ',,,',
  'x,y',
  '.5',
  '1.',
  'w=1e5',
  '__proto__',
  'constructor',
  'toString',
  'hasOwnProperty',
  '__proto__=1',
  'constructor(x)',
];

// Linear congruential generator: same seed, same strings.
function makeGenerator(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const ALPHABET = [
  ...'abcdefghijklmnopqrstuvwxyzABCDEF0123456789',
  ...'()=-_/#.%,: \t',
  'hover',
  'dark',
  'pad',
  'bg-',
  'ç',
  '😀',
];

function generate(count: number): string[] {
  const next = makeGenerator(20261201);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const length = Math.floor(next() * 40);
    let text = '';
    for (let j = 0; j < length; j++) {
      text += ALPHABET[Math.floor(next() * ALPHABET.length)];
    }
    out.push(text);
  }
  return out;
}

const SAMPLES = [...TRICKY, ...generate(2000)];

describe('never throws (R2, R42)', () => {
  it('returns a result for every sample', () => {
    for (const look of SAMPLES) {
      expect(() => resolveLook(look), JSON.stringify(look)).not.toThrow();
    }
  });
});

describe('result shape (R1)', () => {
  it('always has style, props and diagnostics, each layers an array', () => {
    for (const look of SAMPLES) {
      const result = resolveLook(look);
      const label = JSON.stringify(look);
      expect(Array.isArray(result.style.layers), label).toBe(true);
      expect(Array.isArray(result.props.layers), label).toBe(true);
      expect(Array.isArray(result.diagnostics), label).toBe(true);
    }
  });

  it('has no empty layer and no repeated property in a layer (R7, R15)', () => {
    for (const look of SAMPLES) {
      const { style, props } = resolveLook(look);
      for (const layer of [...style.layers, ...props.layers]) {
        expect(Object.keys(layer.declarations).length, look).toBeGreaterThan(0);
      }
    }
  });
});

describe('positions stay inside the look (R38)', () => {
  it('0 <= start <= end <= look.length for every diagnostic', () => {
    for (const look of SAMPLES) {
      for (const d of resolveLook(look).diagnostics) {
        const label = `${JSON.stringify(look)} ${d.code}`;
        expect(d.position.start, label).toBeGreaterThanOrEqual(0);
        expect(d.position.end, label).toBeGreaterThanOrEqual(d.position.start);
        expect(d.position.end, label).toBeLessThanOrEqual(look.length);
      }
    }
  });
});

describe('diagnostic order (R39)', () => {
  it('is sorted by start, then by code', () => {
    for (const look of SAMPLES) {
      const diagnostics = resolveLook(look).diagnostics;
      for (let i = 1; i < diagnostics.length; i++) {
        const a = diagnostics[i - 1];
        const b = diagnostics[i];
        if (a === undefined || b === undefined) continue;
        const ordered =
          a.position.start < b.position.start ||
          (a.position.start === b.position.start && a.code <= b.code);
        expect(ordered, `${JSON.stringify(look)} ${a.code} ${b.code}`).toBe(
          true,
        );
      }
    }
  });
});

describe('JSON round trip and determinism (R3, R4)', () => {
  it('survives JSON.parse(JSON.stringify(ir)) unchanged', () => {
    for (const look of SAMPLES) {
      const result = resolveLook(look);
      expect(JSON.parse(JSON.stringify(result)), look).toStrictEqual(result);
    }
  });

  it('two calls give an equal result', () => {
    for (const look of SAMPLES) {
      expect(resolveLook(look), look).toStrictEqual(resolveLook(look));
    }
  });

  it('an explicit default theme gives the same result as no theme', () => {
    for (const look of TRICKY) {
      expect(resolveLook(look, defaultTheme), look).toStrictEqual(
        resolveLook(look),
      );
    }
  });

  it('calling with other looks in between does not change the result', () => {
    const before = resolveLook('foo hover(bar)');
    resolveLook('x)');
    resolveLook('hover(');
    expect(resolveLook('foo hover(bar)')).toStrictEqual(before);
  });
});

describe('does not mutate the theme (R4)', () => {
  it('leaves the default theme equal to a deep copy taken before', () => {
    const copy = structuredClone(defaultTheme);
    for (const look of TRICKY) resolveLook(look);
    expect(defaultTheme).toStrictEqual(copy);
  });
});

describe('environment independence (R41)', () => {
  it('emits the diagnostics whatever NODE_ENV says', () => {
    const original = process.env.NODE_ENV;
    try {
      const results = ['production', 'development', 'test', undefined].map(
        (value) => {
          if (value === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = value;
          return resolveLook('foo hover(');
        },
      );
      for (const result of results) {
        expect(result.diagnostics.length).toBeGreaterThan(0);
        expect(result).toStrictEqual(results[0]);
      }
    } finally {
      if (original === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = original;
    }
  });
});

describe('prototype-like names are plain unknown classes (R2)', () => {
  it.each([['__proto__'], ['constructor'], ['toString'], ['hasOwnProperty']])(
    '%s',
    (name) => {
      const result = resolveLook(name);
      expect(result.style.layers).toStrictEqual([]);
      expect(result.props.layers).toStrictEqual([]);
      expect(result.diagnostics.map((d) => d.code)).toStrictEqual(['AW101']);
      expect(result.diagnostics[0]?.position).toStrictEqual({
        start: 0,
        end: name.length,
      });
    },
  );
});
