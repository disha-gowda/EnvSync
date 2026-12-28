/**
 * Levenshtein Distance & Typo Detection Engine
 *
 * Time Complexity:
 * - Single pair distance(a, b): O(|a| * |b|)
 * - Space Complexity: O(min(|a|, |b|)) using two rolling rows
 * - Batch suggestion matching (U unexpected keys vs M missing keys):
 *   O(min(U * M, MAX_COMPARISONS) * L^2), where L is max key length.
 *
 * Limitations:
 * - Purely lexical edit-distance matching (does not use semantic meaning).
 * - Short keys (< 4 characters) are conservatively guarded to avoid false positives.
 * - Transpositions count as 2 edits in classic Levenshtein distance (e.g., PORT vs PROT).
 * - Never auto-modifies user configurations; suggestions are strictly advisory.
 */

const DEFAULT_SIMILARITY_THRESHOLD = 0.62;
const MAX_COMPARISONS = 2500;
const MIN_KEY_LENGTH = 3;

export function levenshteinDistance(source, target) {
  const a = String(source || '').toUpperCase();
  const b = String(target || '').toUpperCase();

  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  // Ensure `short` is always the shorter string for O(min(|a|, |b|)) space
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;

  let prevRow = Array.from({ length: short.length + 1 }, (_, i) => i);
  let currRow = new Array(short.length + 1);

  for (let i = 1; i <= long.length; i += 1) {
    currRow[0] = i;
    const longChar = long.charCodeAt(i - 1);

    for (let j = 1; j <= short.length; j += 1) {
      const cost = longChar === short.charCodeAt(j - 1) ? 0 : 1;
      const deletion = prevRow[j] + 1;
      const insertion = currRow[j - 1] + 1;
      const substitution = prevRow[j - 1] + cost;
      currRow[j] = Math.min(deletion, insertion, substitution);
    }

    const temp = prevRow;
    prevRow = currRow;
    currRow = temp;
  }

  return prevRow[short.length];
}

export function calculateSimilarity(source, target) {
  const a = String(source || '');
  const b = String(target || '');
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const distance = levenshteinDistance(a, b);
  return Number((1 - distance / maxLen).toFixed(3));
}

export function detectTypoSuggestions(
  unexpectedKeys = [],
  missingExpectedKeys = [],
  options = {}
) {
  const threshold =
    typeof options.threshold === 'number' ? options.threshold : DEFAULT_SIMILARITY_THRESHOLD;
  const maxComparisons =
    typeof options.maxComparisons === 'number' ? options.maxComparisons : MAX_COMPARISONS;
  const dismissedSet = new Set(
    (options.dismissedKeys || []).map((pair) => String(pair).toUpperCase())
  );

  if (unexpectedKeys.length === 0 || missingExpectedKeys.length === 0) {
    return [];
  }

  const suggestions = [];
  let comparisons = 0;

  for (const unexpectedKey of unexpectedKeys) {
    if (comparisons >= maxComparisons) break;
    const upperUnexpected = String(unexpectedKey || '').toUpperCase();
    if (upperUnexpected.length < MIN_KEY_LENGTH) continue;

    let bestMatch = null;

    for (const expectedKey of missingExpectedKeys) {
      if (comparisons >= maxComparisons) break;
      const upperExpected = String(expectedKey || '').toUpperCase();
      if (upperExpected.length < MIN_KEY_LENGTH) continue;
      if (upperUnexpected === upperExpected) continue;

      // Cheap length-difference lower bound pruning
      const maxLen = Math.max(upperUnexpected.length, upperExpected.length);
      const minLen = Math.min(upperUnexpected.length, upperExpected.length);
      if (Math.abs(maxLen - minLen) / maxLen > 1 - threshold) {
        continue;
      }

      comparisons += 1;
      const distance = levenshteinDistance(upperUnexpected, upperExpected);
      const similarity = Number((1 - distance / maxLen).toFixed(3));

      // Guard against excessive false positives on short keys
      if (maxLen <= 4 && distance > 1) continue;
      if (maxLen <= 6 && distance > 2) continue;

      if (similarity >= threshold && distance <= Math.max(1, Math.min(3, Math.floor(maxLen * 0.45)))) {
        if (
          !bestMatch ||
          similarity > bestMatch.similarity ||
          (similarity === bestMatch.similarity && distance < bestMatch.distance)
        ) {
          bestMatch = {
            unexpectedKey,
            suggestedKey: expectedKey,
            distance,
            similarity,
            reason: `Levenshtein edit distance of ${distance} (${Math.round(
              similarity * 100
            )}% similar) between "${unexpectedKey}" and missing expected key "${expectedKey}".`,
            dismissed: dismissedSet.has(`${upperUnexpected}->${upperExpected}`),
          };
        }
      }
    }

    if (bestMatch) {
      suggestions.push(bestMatch);
    }
  }

  return suggestions.sort((a, b) => b.similarity - a.similarity || a.distance - b.distance);
}

