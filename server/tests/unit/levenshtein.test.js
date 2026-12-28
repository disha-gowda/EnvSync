import { describe, it, expect } from 'vitest';
import {
  levenshteinDistance,
  calculateSimilarity,
  detectTypoSuggestions,
} from '../../src/services/levenshteinService.js';

describe('Levenshtein Distance & Typo Detection Engine', () => {
  it('returns 0 for identical keys (case-insensitive)', () => {
    expect(levenshteinDistance('DATABASE_URL', 'DATABASE_URL')).toBe(0);
    expect(levenshteinDistance('database_url', 'DATABASE_URL')).toBe(0);
  });

  it('handles empty strings correctly', () => {
    expect(levenshteinDistance('', 'PORT')).toBe(4);
    expect(levenshteinDistance('PORT', '')).toBe(4);
  });

  it('detects single-character omission typo (DATABSE_URL -> DATABASE_URL)', () => {
    expect(levenshteinDistance('DATABSE_URL', 'DATABASE_URL')).toBe(1);
    expect(calculateSimilarity('DATABSE_URL', 'DATABASE_URL')).toBeGreaterThan(0.9);

    const suggestions = detectTypoSuggestions(['DATABSE_URL'], ['DATABASE_URL']);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].unexpectedKey).toBe('DATABSE_URL');
    expect(suggestions[0].suggestedKey).toBe('DATABASE_URL');
    expect(suggestions[0].distance).toBe(1);
    expect(suggestions[0].dismissed).toBe(false);
    expect(suggestions[0].reason).toContain('edit distance of 1');
  });

  it('avoids false positives for short unrelated keys', () => {
    const suggestions = detectTypoSuggestions(['FOO', 'AB'], ['BAR', 'CD']);
    expect(suggestions).toHaveLength(0);
  });

  it('respects configurable similarity threshold', () => {
    const strict = detectTypoSuggestions(['DB_URI_EXTRA'], ['DATABASE_URL'], { threshold: 0.9 });
    expect(strict).toHaveLength(0);
  });

  it('marks previously dismissed typo pairs as dismissed', () => {
    const suggestions = detectTypoSuggestions(['DATABSE_URL'], ['DATABASE_URL'], {
      dismissedKeys: ['DATABSE_URL->DATABASE_URL'],
    });
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].dismissed).toBe(true);
  });

  it('caps expensive comparisons for very large key sets', () => {
    const unexpected = Array.from({ length: 100 }, (_, i) => `UNEXP_KEY_${i}_LONG`);
    const missing = Array.from({ length: 100 }, (_, i) => `EXPECT_KEY_${i}_LONG`);
    const suggestions = detectTypoSuggestions(unexpected, missing, { maxComparisons: 50 });
    expect(Array.isArray(suggestions)).toBe(true);
  });
});

