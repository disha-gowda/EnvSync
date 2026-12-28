import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Upload,
  ShieldCheck,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client.js';
import { Breadcrumbs } from '../components/common/Breadcrumbs.jsx';
import { ErrorBanner } from '../components/common/ErrorBanner.jsx';
import { MAX_ENV_FILE_SIZE_BYTES, parseEnvToMetadata } from '../utils/envParser.js';
import { extractApiError } from '../utils/format.js';

export function ConfigImportPage() {
  const { environmentId } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [envInfo, setEnvInfo] = useState(null);
  const [rules, setRules] = useState([]);
  const [rawText, setRawText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parseResult, setParseResult] = useState(null);
  const [parseError, setParseError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadContext = useCallback(async () => {
    try {
      const envRes = await api.get(`/environments/${environmentId}`);
      const env = envRes.data?.data?.environment;
      setEnvInfo(env);
      if (env?.projectId) {
        const ruleRes = await api.get(`/projects/${env.projectId}/rules`);
        setRules(ruleRes.data?.data?.rules || []);
      }
    } catch (err) {
      setParseError(extractApiError(err, 'Unable to load environment context.'));
    }
  }, [environmentId]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const clearRawMemory = () => {
    setRawText('');
    setSelectedFileName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAnalyze = (textToParse) => {
    setParseError('');
    try {
      const result = parseEnvToMetadata(textToParse, rules);
      setParseResult(result);
      // Immediately clear raw input text once parsed into sanitized metadata
      setRawText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      toast.success(`Parsed ${result.metadata.length} keys locally. Raw values cleared from view.`);
    } catch (err) {
      setParseResult(null);
      setParseError(err.message || 'Failed to parse configuration file.');
    }
  };

  const processFile = (file) => {
    setParseError('');
    if (!file) return;
    if (file.size > MAX_ENV_FILE_SIZE_BYTES) {
      setParseError('File exceeds the 1 MB limit. Please upload a smaller .env file.');
      return;
    }
    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      handleAnalyze(content);
    };
    reader.onerror = () => {
      setParseError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    processFile(file);
  };

  const handleCancelImport = () => {
    clearRawMemory();
    setParseResult(null);
    setParseError('');
    navigate(`/environments/${environmentId}`);
  };

  const handleConfirmImport = async () => {
    if (!parseResult) return;
    setSubmitting(true);
    try {
      // Strictly send sanitized metadata only — ZERO secret values leave the browser
      const payload = {
        metadata: parseResult.metadata.map((item) => ({
          key: item.key,
          isPresent: item.isPresent,
          isEmpty: item.isEmpty,
          detectedType: item.detectedType,
          isValid: item.isValid,
          duplicateCount: item.duplicateCount,
          hasInvalidSyntax: item.hasInvalidSyntax,
          namingValid: item.namingValid,
          typeValidations: item.typeValidations,
        })),
        invalidLinesCount: parseResult.summary.invalidLinesCount,
      };
      const res = await api.post(`/environments/${environmentId}/import`, payload);
      clearRawMemory();
      setParseResult(null);
      toast.success(res.data?.message || 'Configuration metadata imported.');
      navigate(`/environments/${environmentId}`);
    } catch (err) {
      toast.error(extractApiError(err, 'Import failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Projects', to: '/projects' },
          { label: envInfo?.projectName || 'Project', to: envInfo ? `/projects/${envInfo.projectId}` : '/projects' },
          { label: envInfo?.name || 'Environment', to: `/environments/${environmentId}` },
          { label: 'Import .env Metadata' },
        ]}
      />

      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Secure .env Metadata Import
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Parse and validate locally in your browser. Actual secret values are never transmitted or stored.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
        <div className="space-y-1 text-xs leading-relaxed">
          <p className="font-semibold">Zero-Secret Privacy Guarantee</p>
          <p>
            Parsing, type checks, empty checks, and duplicate detection run 100% client-side. Raw
            input is cleared immediately after parsing. Only sanitized key metadata leaves your
            browser. Client-reported validation is advisory and cannot independently verify live
            server configuration.
          </p>
        </div>
      </div>

      {parseError && <ErrorBanner message={parseError} />}

      {!parseResult ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Drag and drop zone */}
          <div className="card p-6">
            <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Upload .env File (max 1 MB)
            </h2>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${
                dragActive
                  ? 'border-[#4F46E5] bg-indigo-50/60 dark:bg-indigo-950/30'
                  : 'border-slate-300 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/30'
              }`}
            >
              <Upload className="mb-3 h-8 w-8 text-[#4F46E5]" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Drag and drop your .env file here
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Supports .env, .env.example, and plain key=value text files
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".env,.txt,.example,text/plain"
                className="hidden"
                onChange={(e) => processFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-primary mt-5"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Select File
              </button>
              {selectedFileName && (
                <p className="mt-3 text-xs text-slate-500">Selected: {selectedFileName}</p>
              )}
            </div>
          </div>

          {/* Paste text area */}
          <div className="card flex flex-col p-6">
            <h2 className="mb-1 text-sm font-semibold text-slate-900 dark:text-white">
              Or Paste Configuration Text
            </h2>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Processed strictly in local browser memory and cleared on parse or cancel.
            </p>
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={9}
              spellCheck={false}
              placeholder={'NODE_ENV=production\nPORT=5000\nDATABASE_URL=https://db.example.com'}
              className="input-field flex-1 font-mono text-xs"
            />
            <div className="mt-4 flex justify-end gap-3">
              <button type="button" onClick={handleCancelImport} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                disabled={!rawText.trim()}
                onClick={() => handleAnalyze(rawText)}
                className="btn-primary"
              >
                Parse & Preview Metadata
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Preview Summary */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Sanitized Metadata Preview ({parseResult.metadata.length} keys)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Raw secret values have been discarded. Review metadata below before saving.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    clearRawMemory();
                    setParseResult(null);
                  }}
                  className="btn-secondary"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleCancelImport}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmImport}
                  className="btn-primary"
                >
                  {submitting ? 'Saving Metadata...' : 'Confirm & Save Metadata'}
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Parsed Keys', val: parseResult.summary.parsedKeys },
                { label: 'Duplicates', val: parseResult.summary.duplicateKeysCount },
                { label: 'Empty Keys', val: parseResult.summary.emptyKeysCount },
                { label: 'Invalid Values', val: parseResult.summary.invalidKeysCount },
                { label: 'Invalid Lines', val: parseResult.summary.invalidLinesCount },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/50">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">{stat.val}</p>
                </div>
              ))}
            </div>
          </div>

          {parseResult.invalidLines.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="mb-1.5 font-semibold">Malformed lines detected (raw text hidden):</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {parseResult.invalidLines.map((line, i) => (
                  <li key={i}>
                    Line {line.lineNumber}: {line.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {parseResult.unsupportedWarnings?.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
              <p className="mb-1 font-semibold">Unsupported syntax warnings:</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {parseResult.unsupportedWarnings.map((w, i) => (
                  <li key={i}>
                    Line {w.lineNumber} ({w.key}): {w.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Key</th>
                    <th className="px-4 py-3">Detected Type</th>
                    <th className="px-4 py-3">Local Validation</th>
                    <th className="px-4 py-3">Duplicates</th>
                    <th className="px-4 py-3">Value Transmitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parseResult.metadata.map((item) => (
                    <tr key={item.key}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {item.key}
                        {!item.namingValid && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] text-[#D97706]">
                            Bad naming
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs uppercase text-slate-600 dark:text-slate-300">
                        {item.detectedType}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {item.isEmpty ? (
                          <span className="inline-flex items-center gap-1 text-[#D97706]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Empty
                          </span>
                        ) : item.isValid ? (
                          <span className="inline-flex items-center gap-1 text-[#16A34A]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#DC2626]">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Invalid
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {item.duplicateCount}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        None (stripped)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="card p-5 text-xs text-slate-600 dark:text-slate-400">
        <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">
          Supported & Unsupported .env Syntax
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="font-semibold text-[#16A34A]">Supported</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>Blank lines, comments (# ...), and CRLF/LF line endings</li>
              <li>Single/double-quoted values and values containing = or #</li>
              <li>Optional export KEY=value syntax</li>
              <li>Empty values, duplicate keys, and malformed line detection</li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-[#D97706]">Unsupported</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              <li>Multiline quoted values spanning multiple lines</li>
              <li>Shell variable interpolation (${'{'}VAR{'}'})</li>
              <li>Command substitution ($(cmd)) or dynamic shell logic</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

