import type { Diagnostic, Position } from '../ir/types.js';

/** `word`: the vocabulary decides whether the class exists. */
interface ClassNode {
  readonly kind: 'class';
  readonly name: string;
  readonly position: Position;
}

/** `family=value`; the family and the value are judged by the vocabulary. */
interface FreeTokenNode {
  readonly kind: 'free';
  readonly family: string;
  /** The text after the `=`, as written. */
  readonly value: string;
  readonly position: Position;
}

/** `name(items)`; `name` is only a `word`, the variants decide if it exists. */
export interface VariantNode {
  readonly kind: 'variant';
  readonly name: string;
  readonly items: readonly SyntaxItem[];
  /**
   * Syntax errors found directly inside; the resolver reports them only if the
   * variant is kept, because a discarded variant reports just itself (R76).
   */
  readonly diagnostics?: readonly Diagnostic[];
  readonly position: Position;
}

export type SyntaxItem = ClassNode | FreeTokenNode | VariantNode;

export interface ParseResult {
  /** Items that survived the syntax errors, in source order. */
  readonly items: readonly SyntaxItem[];
  /**
   * Syntax diagnostics outside any variant (AW001 to AW003, AW006, AW007,
   * AW010), unsorted; the ones inside a variant are in its node.
   */
  readonly diagnostics: readonly Diagnostic[];
}
