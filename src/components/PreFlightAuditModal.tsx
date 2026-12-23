import React, { useState, useMemo } from 'react';
import { useCardStore } from '../store/useCardStore';
import { auditWritingQuality, applyWritingAutoFix, type WritingIssue } from '../utils/writingLint';
import { useModalA11y } from '../hooks/useModalA11y';
import { ReportShell } from './ReportShell';
import {
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Info,
  Wand2,
  X,
  Sparkles,
  ArrowRight,
  Zap,
} from 'lucide-react';

interface PreFlightAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PreFlightAuditModal: React.FC<PreFlightAuditModalProps> = ({ isOpen, onClose }) => {
  const { activeCard, updateActiveCardData, setActiveTab } = useCardStore();
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [appliedFixes, setAppliedFixes] = useState<Set<string>>(new Set());

  const modalRef = useModalA11y(isOpen, onClose);

  const lintResult = useMemo(() => {
    return auditWritingQuality(activeCard);
  }, [activeCard]);

  if (!isOpen || !activeCard) return null;

  const filteredIssues = lintResult.issues.filter((issue) => {
    if (selectedFilter === 'all') return true;
    return issue.severity === selectedFilter;
  });

  const passCount = lintResult.criticalCount + lintResult.warningCount === 0 ? 1 : 0;
  const reportCopyText = [
    `# Pre-flight audit: ${activeCard.data.name || 'Untitled card'}`,
    `Errors: ${lintResult.criticalCount} · Warnings: ${lintResult.warningCount} · Enhancements: ${lintResult.infoCount} · Score: ${lintResult.score}/100 (${lintResult.status.replace('_', ' ')})`,
    '',
    ...(lintResult.issues.length
      ? lintResult.issues.map((i) => `- [${i.severity}] ${i.title} (${i.field}): ${i.description} Recommendation: ${i.recommendation}`)
      : ['No issues found.']),
  ].join('\n');

  const handleApplyAutoFix = (issue: WritingIssue) => {
    if (!activeCard) return;
    const fixed = applyWritingAutoFix(activeCard, issue);
    updateActiveCardData((card) => ({
      ...card,
      data: fixed.data,
    }));
    setAppliedFixes((prev) => new Set(prev).add(issue.id));
  };

  const getSeverityBadge = (severity: WritingIssue['severity']) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-950/80 border border-red-800/80 text-red-300 flex items-center gap-1 shrink-0">
            <ShieldAlert className="w-3 h-3 text-red-400" />
            Critical Error
          </span>
        );
      case 'warning':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-950/80 border border-amber-800/80 text-amber-300 flex items-center gap-1 shrink-0">
            <AlertTriangle className="w-3 h-3 text-amber-400" />
            Warning
          </span>
        );
      case 'info':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 flex items-center gap-1 shrink-0">
            <Info className="w-3 h-3 text-cyan-400" />
            Enhancement
          </span>
        );
    }
  };

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="Pre-Flight Writing Quality Audit"
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 transition-opacity duration-300 opacity-100"
    >
      <div className="absolute inset-0 bg-void-950/80 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-void-900 border border-knight-700/50 rounded-2xl p-6 w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-knight-700/40 pb-4 mb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-maroon-500/20 text-maroon-400 flex items-center justify-center border border-maroon-500/30">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-mist-100 flex items-center gap-2">
                Zero-Cost Pre-Flight Writing Quality Audit
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-emerald-950 text-emerald-400 border border-emerald-800">
                  100% Offline / Free
                </span>
              </h2>
              <p className="text-xs text-knight-400">
                Instant writing quality heuristics & roleplay flaw detection before burning BYOK tokens
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="text-knight-400 hover:text-mist-200 transition-colors p-2 min-w-10 min-h-10 flex items-center justify-center rounded-lg touch-fast active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Pass / warning / error buckets first; score is secondary. */}
        <div className="grid grid-cols-3 gap-2 mb-2 shrink-0" aria-label="Audit result buckets">
          <div className={`p-3 rounded-xl border flex flex-col items-center ${passCount ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300' : 'border-knight-800 bg-void-950/80 text-knight-400'}`}>
            <span className="text-[10px] uppercase font-mono tracking-wider font-semibold">Pass</span>
            <span className="text-xl font-black">{passCount ? '✓' : '—'}</span>
            <span className="text-[10px]">{passCount ? 'No errors or warnings' : 'Not passing yet'}</span>
          </div>
          <div className="p-3 rounded-xl border border-amber-800/80 bg-void-950/80 flex flex-col items-center text-amber-300">
            <span className="text-[10px] uppercase font-mono tracking-wider font-semibold">Warnings</span>
            <span className="text-xl font-black">{lintResult.warningCount}</span>
            <span className="text-[10px] text-knight-400">+ {lintResult.infoCount} enhancements</span>
          </div>
          <div className="p-3 rounded-xl border border-red-800/80 bg-void-950/80 flex flex-col items-center text-red-300">
            <span className="text-[10px] uppercase font-mono tracking-wider font-semibold">Errors</span>
            <span className="text-xl font-black">{lintResult.criticalCount}</span>
            <span className="text-[10px] text-knight-400">Critical issues</span>
          </div>
        </div>
        <p className="mb-3 shrink-0 truncate text-[11px] text-knight-400">
          Zero token cost · runs offline on your device · Score {lintResult.score}/100 ({lintResult.status.replace('_', ' ')})
        </p>

        <div className="min-h-0 grow overflow-y-auto pr-1 [&_.fixed]:z-[110]">
        <ReportShell
          title="Pre-flight findings"
          summary={`${lintResult.criticalCount} errors · ${lintResult.warningCount} warnings · ${lintResult.infoCount} enhancements`}
          copyText={reportCopyText}
        >
        {/* Filter Bar */}
        <div className="flex items-center justify-between border-b border-knight-700/40 pb-3 mb-3">
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', `All Issues (${lintResult.issues.length})`],
              ['critical', `Critical (${lintResult.criticalCount})`],
              ['warning', `Warnings (${lintResult.warningCount})`],
              ['info', `Enhancements (${lintResult.infoCount})`],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setSelectedFilter(value)}
                aria-pressed={selectedFilter === value}
                className={`min-h-11 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                  selectedFilter === value
                    ? 'bg-maroon-600 text-white shadow-sm'
                    : 'bg-void-950 text-knight-400 hover:text-mist-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Issue Cards Scrollable List */}
        <div className="space-y-3">
          {filteredIssues.length === 0 ? (
            <div className="p-8 text-center text-knight-400 space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto opacity-80" />
              <p className="text-sm font-semibold text-mist-100">No issues found in this category!</p>
              <p className="text-xs">Your character card passes all pre-flight writing quality heuristics cleanly.</p>
            </div>
          ) : (
            filteredIssues.map((issue) => {
              const isFixed = appliedFixes.has(issue.id);
              return (
                <div
                  key={issue.id}
                  className={`p-4 rounded-xl border transition-all ${
                    isFixed
                      ? 'bg-emerald-950/20 border-emerald-800/50 opacity-60'
                      : issue.severity === 'critical'
                      ? 'bg-void-950 border-red-900/50 hover:border-red-800/80'
                      : issue.severity === 'warning'
                      ? 'bg-void-950 border-amber-900/50 hover:border-amber-800/80'
                      : 'bg-void-950 border-knight-800 hover:border-knight-700'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {getSeverityBadge(issue.severity)}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-void-800 border border-knight-700 text-knight-300 uppercase">
                        Field: {issue.field}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-maroon-950/60 border border-maroon-800/60 text-maroon-300">
                        {issue.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          onClose();
                          setActiveTab('editor');
                        }}
                        className="text-[11px] text-knight-400 hover:text-mist-100 underline underline-offset-2 flex items-center gap-1"
                      >
                        Jump to Editor <ArrowRight className="w-3 h-3" />
                      </button>

                      {issue.autoFixAvailable && (
                        <button
                          onClick={() => handleApplyAutoFix(issue)}
                          disabled={isFixed}
                          className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm ${
                            isFixed
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800 cursor-default'
                              : 'bg-gradient-to-r from-maroon-600 to-maroon-800 hover:from-maroon-500 hover:to-maroon-700 text-white'
                          }`}
                        >
                          {isFixed ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                              Auto-Fixed!
                            </>
                          ) : (
                            <>
                              <Wand2 className="w-3.5 h-3.5" />
                              Auto-Fix Issue
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="text-xs font-semibold text-mist-100 mb-1">{issue.title}</h3>
                  <p className="text-xs text-knight-300 mb-2 leading-relaxed">{issue.description}</p>

                  <div className="p-2.5 rounded-lg bg-void-900 border border-knight-800 text-[11px] space-y-1">
                    <div className="font-semibold text-maroon-300 flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3" /> Recommendation:
                    </div>
                    <p className="text-knight-300 leading-normal">{issue.recommendation}</p>
                  </div>

                  {issue.snippet && (
                    <div className="mt-2 text-[10px] font-mono bg-void-950 p-2 rounded border border-knight-800/80 text-knight-400 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      Snippet: <span className="text-mist-200">"{issue.snippet}"</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        </ReportShell>
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-knight-700/40 flex items-center justify-between shrink-0">
          <span className="text-xs text-knight-400">
            {lintResult.issues.length} {lintResult.issues.length === 1 ? 'issue' : 'issues'} found. Checked on your device, no AI used.
          </span>
          <button
            onClick={onClose}
            className="px-5 py-1.5 rounded-xl text-xs font-semibold bg-void-800 hover:bg-knight-700 text-mist-100 border border-knight-700 transition-all"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
