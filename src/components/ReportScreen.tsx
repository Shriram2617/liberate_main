import React, { useState } from 'react'
import {
  FileText, AlertCircle, ArrowLeft, CheckCircle, Info,
  Scale, ListChecks, ExternalLink, BookOpen,
  Gavel, Shield, Download, HeartHandshake, Loader2, X,
} from 'lucide-react'
import type { CaseExtraction, SectionMapping, AssessmentResult } from '../types/case'
import { buildReport, type CaseReport } from '../lib/reportService'
import type { AssessmentSummary } from '../lib/assessmentService'
import { createLegalAidRequest } from '../lib/lawyerService'

interface ReportScreenProps {
  extraction: CaseExtraction
  mappings: SectionMapping[]
  assessments: AssessmentResult[]
  framework: string
  frameworkNotes: string[]
  summary: AssessmentSummary | null
  caseId: string
  onBack: () => void
  onRestart: () => void
}

const bailableColors: Record<string, string> = {
  bailable: 'bg-green-100 text-green-800 border-green-200',
  non_bailable: 'bg-red-100 text-red-800 border-red-200',
  unknown: 'bg-gray-100 text-gray-600 border-gray-200',
}

const outcomeColors: Record<string, string> = {
  potentially_eligible: 'bg-green-100 text-green-800 border-green-200',
  requires_legal_review: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  not_currently_eligible: 'bg-red-100 text-red-800 border-red-200',
  insufficient_information: 'bg-blue-100 text-blue-800 border-blue-200',
}

const ReportScreen: React.FC<ReportScreenProps> = ({
  extraction,
  mappings,
  assessments,
  framework,
  frameworkNotes,
  caseId,
  onBack,
  onRestart,
}) => {
  const [report] = useState<CaseReport>(() =>
    buildReport(extraction, mappings, assessments, framework, frameworkNotes)
  )

  const [showLegalAidModal, setShowLegalAidModal] = useState(false)
  const [legalAidMessage, setLegalAidMessage] = useState('')
  const [legalAidStatus, setLegalAidStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const [legalAidError, setLegalAidError] = useState<string | null>(null)

  const handleDownload = () => {
    // Create a printable HTML version of the report
    const printWindow = window.open('', '_blank')
    if (!printWindow) return

    const html = generatePrintableHtml(report)
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.print()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center space-x-3">
            <FileText className="w-8 h-8 text-red-600" />
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Case Report</h2>
              <p className="text-sm text-gray-600">
                As of {report.as_of_date} · {report.is_verified ? 'Verified' : 'Unverified'}
              </p>
            </div>
          </div>
          <button
            onClick={handleDownload}
            className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium text-sm"
          >
            <Download className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Unverified warning */}
      {!report.is_verified && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3">
          <Shield className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-yellow-800">Unverified Report</p>
            <p className="text-sm text-yellow-700 mt-1">
              This report has not been reviewed by a lawyer. It must be verified before any bail
              application is filed. The court alone decides bail.
            </p>
          </div>
        </div>
      )}

      {/* Legal Framework */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <Gavel className="w-5 h-5 text-red-600" />
          <h3 className="text-lg font-semibold text-gray-900">Legal Framework</h3>
        </div>
        <p className="text-base font-medium text-gray-900 mb-2">{report.legal_framework}</p>
        <div className="space-y-1">
          {report.framework_notes.map((note, i) => (
            <p key={i} className="text-sm text-gray-600">{note}</p>
          ))}
        </div>
      </div>

      {/* Preliminary status */}
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-5">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-semibold text-yellow-900">Preliminary Status</h3>
            <p className="text-sm text-yellow-800 mt-1">{report.preliminary_status}</p>
            <p className="text-sm text-yellow-800 mt-1">{report.preliminary_route}</p>
          </div>
        </div>
      </div>

      {/* Case Summary */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-4">
          <Info className="w-5 h-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900">Case Summary</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {report.case_summary.map((field, i) => (
            <div key={i} className="flex flex-col">
              <span className="text-xs font-medium text-gray-500 uppercase">{field.label}</span>
              <span className={`text-sm ${field.value ? 'text-gray-900' : 'text-gray-500 italic'}`}>
                {field.value || (field.status === 'needs_verification' ? 'UNKNOWN — needs verification' : 'UNKNOWN — not mentioned in FIR')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Sections */}
      {report.sections.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center space-x-2 mb-4">
            <Scale className="w-5 h-5 text-red-600" />
            <h3 className="text-lg font-semibold text-gray-900">Legal Sections</h3>
          </div>
          <div className="space-y-4">
            {report.sections.map((s, i) => (
              <div key={i} className="border-b border-gray-100 last:border-b-0 pb-4 last:pb-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="font-bold text-gray-900">{s.act} s.{s.section}</span>
                  <span className={`text-xs px-2 py-0.5 rounded border ${bailableColors[s.bailable] || bailableColors.unknown}`}>
                    {s.bailable === 'bailable' ? 'Bailable' : s.bailable === 'non_bailable' ? 'Non-bailable' : 'Unknown'}
                  </span>
                  {s.ipc_bns_equivalent && (
                    <span className="text-xs text-gray-500">≈ {s.ipc_bns_equivalent}</span>
                  )}
                </div>
                <p className="text-sm text-gray-700 mb-1">{s.description}</p>
                <p className="text-sm text-gray-600"><span className="font-medium">Punishment:</span> {s.punishment}</p>
                <p className="text-sm text-gray-600"><span className="font-medium">Triable by:</span> {s.triable_court}</p>
                <p className="text-sm text-gray-600"><span className="font-medium">Bail provision:</span> {s.bail_provision}</p>
                {s.source_url && (
                  <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-1">
                    <ExternalLink className="w-3 h-3" /> Verified source
                  </a>
                )}
                {s.flags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {s.flags.map((f) => (
                      <span key={f} className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded border border-yellow-200">
                        {f.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assessment Results */}
      {report.assessments.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center space-x-2 mb-4">
            <Scale className="w-5 h-5 text-red-600" />
            <h3 className="text-lg font-semibold text-gray-900">Bail Assessment</h3>
          </div>
          <div className="space-y-4">
            {report.assessments.map((a, i) => (
              <div key={i} className="border-b border-gray-100 last:border-b-0 pb-4 last:pb-0">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h4 className="font-semibold text-gray-900">{a.route_label}</h4>
                    <p className="text-xs text-gray-500">Rule {a.rule_id} (v{a.rule_version})</p>
                  </div>
                  <span className={`text-xs px-3 py-1 rounded-lg border ${outcomeColors[a.outcome] || outcomeColors.requires_legal_review}`}>
                    {a.outcome_label}
                  </span>
                </div>
                <p className="text-sm text-gray-700 mb-2">{a.reasoning}</p>
                {a.calculation && (
                  <div className="bg-gray-50 rounded p-2 mb-2 text-xs text-gray-700 font-mono whitespace-pre-wrap">
                    {JSON.stringify(a.calculation, null, 2)}
                  </div>
                )}
                {a.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {a.sources.map((s, j) => (
                      <span key={j} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-700 rounded">{s}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missing Facts */}
      {report.missing_facts.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <div className="flex items-center space-x-2 mb-3">
            <AlertCircle className="w-5 h-5 text-yellow-600" />
            <h3 className="text-lg font-semibold text-yellow-900">Missing Information</h3>
          </div>
          <ul className="space-y-1">
            {report.missing_facts.map((f, i) => (
              <li key={i} className="text-sm text-yellow-800 flex items-start gap-2">
                <Info className="w-3 h-3 flex-shrink-0 mt-1" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Judicial Consideration Factors */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <Gavel className="w-5 h-5 text-red-600" />
          <h3 className="text-lg font-semibold text-gray-900">Judicial Consideration Factors</h3>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          These are factors a court considers when deciding bail. The system does not assign a risk score.
        </p>
        <div className="space-y-3">
          {report.judicial_factors.map((f, i) => (
            <div key={i} className="flex items-start justify-between gap-4 pb-2 border-b border-gray-100 last:border-b-0">
              <div className="flex-1">
                <p className="font-medium text-gray-900 text-sm">{f.factor}</p>
                <p className="text-xs text-gray-500">{f.description}</p>
              </div>
              <div className="text-right flex-shrink-0">
                {f.known ? (
                  <span className="text-xs text-gray-700">{f.value || 'Known'}</span>
                ) : (
                  <span className="text-xs text-gray-400 italic">Unknown</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Next Steps */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <CheckCircle className="w-5 h-5 text-green-600" />
          <h3 className="text-lg font-semibold text-gray-900">Next Steps</h3>
        </div>
        <ol className="space-y-2">
          {report.next_steps.map((step, i) => (
            <li key={i} className="text-sm text-gray-700 flex items-start gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-red-100 text-red-700 rounded-full flex items-center justify-center text-xs font-bold">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Checklist */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-4">
          <ListChecks className="w-5 h-5 text-red-600" />
          <h3 className="text-lg font-semibold text-gray-900">Case Checklist</h3>
        </div>
        {Object.entries(
          report.checklist.reduce<Record<string, typeof report.checklist>>((acc, item) => {
            if (!acc[item.category]) acc[item.category] = []
            acc[item.category].push(item)
            return acc
          }, {}),
        ).map(([category, items]) => (
          <div key={category} className="mb-4 last:mb-0">
            <h4 className="text-sm font-semibold text-gray-700 uppercase mb-2">{category}</h4>
            <div className="space-y-2">
              {items.map((item, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${item.done ? 'bg-green-500 border-green-500' : 'border-gray-300'}`}>
                    {item.done && <CheckCircle className="w-3 h-3 text-white" />}
                  </div>
                  <span className={`text-sm ${item.done ? 'text-gray-500 line-through' : 'text-gray-900'}`}>
                    {item.item}
                  </span>
                  {item.notes && <span className="text-xs text-gray-400">({item.notes})</span>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Legal Aid */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-4">
          <BookOpen className="w-5 h-5 text-green-600" />
          <h3 className="text-lg font-semibold text-gray-900">Where to Get Legal Aid</h3>
        </div>
        <div className="space-y-3">
          {report.legal_aid.map((aid, i) => (
            <div key={i} className="border-b border-gray-100 last:border-b-0 pb-3 last:pb-0">
              <p className="font-medium text-gray-900 text-sm">{aid.name}</p>
              <p className="text-sm text-gray-600">{aid.description}</p>
              {aid.url && (
                <a href={aid.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-1">
                  <ExternalLink className="w-3 h-3" /> {aid.url}
                </a>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="bg-gray-50 border border-gray-300 p-4 rounded-lg">
        <div className="flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-gray-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-gray-700 leading-relaxed">{report.disclaimer}</p>
        </div>
      </div>

      {/* Request Legal Aid */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <HeartHandshake className="w-5 h-5 text-green-600" />
          <h3 className="text-lg font-semibold text-gray-900">Request Legal Aid</h3>
        </div>
        <p className="text-sm text-gray-600 mb-4">
          You can request a verified lawyer to review your case. Your case details will be shared only after you give consent. You can revoke access at any time.
        </p>
        {legalAidStatus === 'success' ? (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-start space-x-3">
            <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-green-800">Request sent successfully</p>
              <p className="text-sm text-green-700 mt-1">
                Your request has been submitted. A verified lawyer will be able to review your case. Check the Lawyer Portal for status updates.
              </p>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowLegalAidModal(true)}
            className="px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition-colors flex items-center space-x-2"
          >
            <HeartHandshake className="w-5 h-5" />
            <span>Request Legal Aid</span>
          </button>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-4">
        <button
          onClick={onBack}
          className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center space-x-2"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back to Assessment</span>
        </button>
        <button
          onClick={onRestart}
          className="flex-1 bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 transition-colors flex items-center justify-center space-x-2"
        >
          <FileText className="w-5 h-5" />
          <span>Start New Case</span>
        </button>
      </div>

      {/* Legal Aid Consent Modal */}
      {showLegalAidModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">Consent to Share Case</h3>
              <button
                onClick={() => setShowLegalAidModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
              <div className="flex items-start space-x-3">
                <Shield className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-800">
                  <p className="font-medium mb-1">What happens when you consent:</p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>Your case report, extracted details, and section mappings will be visible to verified lawyers.</li>
                    <li>Only lawyers whose registration has been verified by an administrator can see your case.</li>
                    <li>The lawyer can review and comment, but cannot change the system's original assessment.</li>
                    <li>You can revoke access at any time.</li>
                    <li>The court alone decides bail. A lawyer review does not guarantee any outcome.</li>
                  </ul>
                </div>
              </div>
            </div>
            <div className="mb-4">
              <label className="text-sm font-medium text-gray-700">Message to lawyer (optional)</label>
              <textarea
                value={legalAidMessage}
                onChange={(e) => setLegalAidMessage(e.target.value)}
                placeholder="Briefly describe what help you need..."
                rows={3}
                className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-600 text-sm"
              />
            </div>
            {legalAidError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {legalAidError}
              </div>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => setShowLegalAidModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  setLegalAidStatus('submitting')
                  setLegalAidError(null)
                  try {
                    await createLegalAidRequest(caseId, legalAidMessage)
                    setLegalAidStatus('success')
                    setShowLegalAidModal(false)
                  } catch (err) {
                    setLegalAidStatus('error')
                    setLegalAidError(err instanceof Error ? err.message : 'Failed to send request')
                  }
                }}
                disabled={legalAidStatus === 'submitting'}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50 flex items-center justify-center space-x-2"
              >
                {legalAidStatus === 'submitting' ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> <span>Sending...</span></>
                ) : (
                  <><CheckCircle className="w-4 h-4" /> <span>I Consent — Send Request</span></>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ---- Printable HTML generator ----

function generatePrintableHtml(report: CaseReport): string {
  const sectionsHtml = report.sections.map((s) => `
    <div class="section-item">
      <h4>${s.act} s.${s.section} — ${s.bailable}</h4>
      <p>${s.description}</p>
      <p><strong>Punishment:</strong> ${s.punishment}</p>
      <p><strong>Triable by:</strong> ${s.triable_court}</p>
      <p><strong>Bail provision:</strong> ${s.bail_provision}</p>
    </div>
  `).join('')

  const assessmentsHtml = report.assessments.map((a) => `
    <div class="assessment-item">
      <h4>${a.route_label}</h4>
      <p class="outcome">${a.outcome_label}</p>
      <p>${a.reasoning}</p>
      ${a.calculation ? `<pre>${JSON.stringify(a.calculation, null, 2)}</pre>` : ''}
      <p><strong>Sources:</strong> ${a.sources.join(', ')}</p>
    </div>
  `).join('')

  const summaryHtml = report.case_summary.map((f) => `
    <tr><td>${f.label}</td><td>${f.value || (f.status === 'needs_verification' ? 'UNKNOWN — needs verification' : 'UNKNOWN — not mentioned in FIR')}</td></tr>
  `).join('')

  const missingHtml = report.missing_facts.map((f) => `<li>${f}</li>`).join('')
  const nextStepsHtml = report.next_steps.map((s, i) => `<li>${i + 1}. ${s}</li>`).join('')

  const checklistHtml = Object.entries(
    report.checklist.reduce<Record<string, typeof report.checklist>>((acc, item) => {
      if (!acc[item.category]) acc[item.category] = []
      acc[item.category].push(item)
      return acc
    }, {}),
  ).map(([category, items]) => `
    <h4>${category}</h4>
    <ul>
      ${items.map((item) => `<li>${item.done ? '[x]' : '[ ]'} ${item.item}</li>`).join('')}
    </ul>
  `).join('')

  const factorsHtml = report.judicial_factors.map((f) => `
    <tr><td>${f.factor}</td><td>${f.known ? f.value || 'Known' : 'Unknown'}</td></tr>
  `).join('')

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>LIBERATE Case Report — ${report.as_of_date}</title>
  <style>
    body { font-family: 'Noto Sans', Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; color: #1f2937; }
    h1 { color: #b91c1c; font-size: 24px; }
    h2 { color: #b91c1c; font-size: 18px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; margin-top: 24px; }
    h3 { font-size: 16px; margin-top: 16px; }
    h4 { font-size: 14px; margin-top: 12px; }
    .disclaimer { background: #f3f4f6; border: 1px solid #d1d5db; padding: 12px; border-radius: 8px; font-size: 12px; margin-top: 20px; }
    .unverified { background: #fefce8; border: 1px solid #fde047; padding: 12px; border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 4px 8px; border-bottom: 1px solid #e5e7eb; font-size: 13px; }
    .section-item, .assessment-item { margin-bottom: 16px; padding: 12px; border: 1px solid #e5e7eb; border-radius: 8px; }
    .outcome { font-weight: bold; }
    pre { background: #f3f4f6; padding: 8px; border-radius: 4px; font-size: 12px; overflow-x: auto; }
    ul { padding-left: 20px; }
    li { font-size: 13px; margin-bottom: 4px; }
  </style>
</head>
<body>
  <h1>LIBERATE — Case Report</h1>
  <p>Tagline: Your Right, Your Bail</p>
  <p><strong>Date:</strong> ${report.as_of_date} · <strong>Status:</strong> ${report.is_verified ? 'Verified' : 'Unverified'}</p>

  <div class="unverified">
    <p><strong>Unverified Report</strong> — This report has not been reviewed by a lawyer. The court alone decides bail.</p>
  </div>

  <h2>Legal Framework</h2>
  <p>${report.legal_framework}</p>
  ${report.framework_notes.map((n) => `<p>${n}</p>`).join('')}

  <h2>Preliminary Status</h2>
  <p><strong>${report.preliminary_status}</strong></p>
  <p>${report.preliminary_route}</p>

  <h2>Case Summary</h2>
  <table>
    <tr><th>Field</th><th>Value</th></tr>
    ${summaryHtml}
  </table>

  <h2>Legal Sections</h2>
  ${sectionsHtml}

  <h2>Bail Assessment</h2>
  ${assessmentsHtml}

  <h2>Missing Information</h2>
  <ul>${missingHtml}</ul>

  <h2>Judicial Consideration Factors</h2>
  <table>
    <tr><th>Factor</th><th>Status</th></tr>
    ${factorsHtml}
  </table>
  <p style="font-size: 12px; color: #6b7280;">The system does not assign a risk score.</p>

  <h2>Next Steps</h2>
  <ul>${nextStepsHtml}</ul>

  <h2>Checklist</h2>
  ${checklistHtml}

  <h2>Legal Aid</h2>
  ${report.legal_aid.map((a) => `<p><strong>${a.name}</strong> — ${a.description}${a.url ? ` (<a href="${a.url}">${a.url}</a>)` : ''}</p>`).join('')}

  <div class="disclaimer">
    ${report.disclaimer}
  </div>
</body>
</html>`
}

export default ReportScreen
