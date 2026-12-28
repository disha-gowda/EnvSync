import { describe, it, expect } from 'vitest';
import { computeContentHash, computeSnapshotDiff } from '../../src/services/snapshotService.js';
import { escapeCsvCell, buildReportCsv } from '../../src/services/csvService.js';

describe('Snapshot Hashing & Diffing', () => {
  it('produces identical contentHash regardless of input array order', () => {
    const a = [
      { key: 'PORT', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0 },
      { key: 'NODE_ENV', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 },
    ];
    const b = [a[1], a[0]];
    expect(computeContentHash(a, 0)).toBe(computeContentHash(b, 0));
  });

  it('computes added, removed, and modified metadata keys accurately', () => {
    const prev = [
      { key: 'KEEP', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 },
      { key: 'MOD', isPresent: true, isEmpty: false, detectedType: 'port', isValid: true, duplicateCount: 0 },
      { key: 'OLD', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 },
    ];
    const next = [
      { key: 'KEEP', isPresent: true, isEmpty: false, detectedType: 'string', isValid: true, duplicateCount: 0 },
      { key: 'MOD', isPresent: true, isEmpty: false, detectedType: 'string', isValid: false, duplicateCount: 0 },
      { key: 'NEW', isPresent: true, isEmpty: false, detectedType: 'url', isValid: true, duplicateCount: 0 },
    ];
    const diff = computeSnapshotDiff(prev, next);
    expect(diff.added).toEqual(['NEW']);
    expect(diff.removed).toEqual(['OLD']);
    expect(diff.modified).toEqual(['MOD']);
  });
});

describe('CSV Export Formula Injection Protection', () => {
  it('neutralizes dangerous spreadsheet formula prefixes', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-cmd|calc')).toBe("'-cmd|calc");
    expect(escapeCsvCell('@HYPERLINK("x")')).toBe('"\'@HYPERLINK(""x"")"');
  });

  it('escapes quotes and commas properly inside report CSV', () => {
    const csv = buildReportCsv({
      projectName: 'Billing, Core',
      environmentName: 'Production',
      status: 'BLOCKED',
      readinessScore: 50,
      issues: [
        {
          type: 'missing_required',
          key: '=BAD_KEY',
          severity: 'Critical',
          required: true,
          expectedType: 'url',
          detectedType: null,
          message: 'Missing "required" key',
          suggestion: 'Add it locally',
        },
      ],
    });
    expect(csv).toContain("'=BAD_KEY");
    expect(csv).toContain('"Billing, Core"');
    expect(csv).toContain('"Missing ""required"" key"');
  });
});
