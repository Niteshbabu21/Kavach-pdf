/**
 * Extractive summarisation that runs entirely on-device.
 * Sentences are scored with TF-IDF cosine similarity (TextRank-style
 * centrality), a position bonus, and length normalisation. The summary
 * is made of the document's own sentences — nothing is generated and
 * no text leaves the browser.
 */

export type SummaryLength = 'short' | 'medium' | 'detailed';

export interface SummaryResult {
  sentences: string[];
  keywords: string[];
  sourceSentences: number;
  sourceWords: number;
}

const STOP = new Set(
  ('a an the and or but if then else when while of at by for with about against between into through during before after above below to from up down in out on off over under again further once here there all any both each few more most other some such no nor not only own same so than too very can will just should now i you he she it we they them his her its our their this that these those am is are was were be been being have has had having do does did doing would could shall may might must as also which who whom what where why how')
    .split(' '),
);

export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const parts = cleaned.match(/[^.!?]+[.!?]+["'”’)]?\s*/g) ?? [cleaned];
  return parts
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);
}

function terms(sentence: string): string[] {
  return (sentence.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []).filter(
    (w) => !STOP.has(w),
  );
}

export function summarize(text: string, length: SummaryLength): SummaryResult {
  const sentences = splitSentences(text);
  const sourceWords = text.trim() ? text.trim().split(/\s+/).length : 0;
  if (sentences.length === 0) {
    return { sentences: [], keywords: [], sourceSentences: 0, sourceWords };
  }
  const ratio = length === 'short' ? 0.12 : length === 'medium' ? 0.25 : 0.45;
  const wanted = Math.max(
    1,
    Math.min(sentences.length, Math.round(sentences.length * ratio)),
  );

  const sentenceTerms = sentences.map(terms);
  const df = new Map<string, number>();
  for (const list of sentenceTerms) {
    for (const w of new Set(list)) df.set(w, (df.get(w) ?? 0) + 1);
  }
  const idf = (w: string) =>
    Math.log((sentences.length + 1) / ((df.get(w) ?? 0) + 1)) + 1;

  // TF-IDF vectors
  const vectors = sentenceTerms.map((list) => {
    const v = new Map<string, number>();
    for (const w of list) v.set(w, (v.get(w) ?? 0) + idf(w));
    const norm = Math.sqrt([...v.values()].reduce((a, b) => a + b * b, 0)) || 1;
    for (const [k, val] of v) v.set(k, val / norm);
    return v;
  });

  // Centrality: average cosine similarity to every other sentence.
  const scores = vectors.map((v, i) => {
    let total = 0;
    for (let j = 0; j < vectors.length; j++) {
      if (i === j) continue;
      let dot = 0;
      const [small, big] =
        v.size < vectors[j].size ? [v, vectors[j]] : [vectors[j], v];
      for (const [k, val] of small) dot += val * (big.get(k) ?? 0);
      total += dot;
    }
    const centrality = vectors.length > 1 ? total / (vectors.length - 1) : 1;
    // Early sentences in a document usually carry the main points.
    const position = 1 + 0.35 * Math.exp(-i / 4);
    // Penalise very short / very long sentences slightly.
    const words = sentences[i].split(/\s+/).length;
    const lengthFactor = words < 7 ? 0.8 : words > 45 ? 0.85 : 1;
    return centrality * position * lengthFactor;
  });

  const ranked = sentences
    .map((s, i) => ({ s, i, score: scores[i] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, wanted)
    .sort((a, b) => a.i - b.i);

  // Keywords: highest TF-IDF terms across the document.
  const termScore = new Map<string, number>();
  for (const list of sentenceTerms) {
    for (const w of list) termScore.set(w, (termScore.get(w) ?? 0) + idf(w));
  }
  const keywords = [...termScore.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  return {
    sentences: ranked.map((r) => r.s),
    keywords,
    sourceSentences: sentences.length,
    sourceWords,
  };
}
