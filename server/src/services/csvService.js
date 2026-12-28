/**
 * Protects CSV exports against spreadsheet formula injection (CWE-1236).
 * Any cell beginning with =, +, -, @, tab, or carriage return is prefixed
 * with a single quote so Excel / Google Sheets treat it strictly as text.
 */
export function escapeCsvCell(rawValue) {
  const str = rawValue === null || rawValue === undefined ? '' : String(rawValue);
  const formulaRisk = /^[=+\-@\t\r]/.test(str);
  const safeStr = formulaRisk ? `'${str}` : str;

  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function buildReportCsv(report) {
  const header = [
    'Project',
    'Environment',
    'Status',
    'Readiness Score (%)',
    'Issue Type',
    'Variable Key',
    'Severity',
    'Required',
    'Expected Type',
    'Detected Type',
    'Message',
    'Suggestion',
  ];

  const rows = [header.map(escapeCsvCell).join(',')];

  if (!report.issues || report.issues.length === 0) {
    rows.push(
      [
        report.projectName,
        report.environmentName,
        report.status,
        report.readinessScore === null ? 'N/A' : `${report.readinessScore}%`,
        'none',
        '',
        '',
        '',
        '',
        '',
        'No configuration issues detected.',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  } else {
    for (const issue of report.issues) {
      rows.push(
        [
          report.projectName,
          report.environmentName,
          report.status,
          report.readinessScore === null ? 'N/A' : `${report.readinessScore}%`,
          issue.type,
          issue.key,
          issue.severity,
          issue.required ? 'Yes' : 'No',
          issue.expectedType || '',
          issue.detectedType || '',
          issue.message,
          issue.suggestion || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return rows.join('\r\n');
}

