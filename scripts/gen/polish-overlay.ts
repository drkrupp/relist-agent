// The overlay of LLM-polished descriptions (data/polished.json), keyed by
// listing id. An entry applies only while the template draft it was written
// from is unchanged, so regenerating never pairs a stale rewrite with new facts.

export type PolishedFile = Record<string, { draftHash: string; text: string }>;

export function hashText(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
