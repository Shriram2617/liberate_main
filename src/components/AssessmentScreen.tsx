import React, { useState } from 'react'
import {
  Scale, AlertCircle, ArrowRight, ArrowLeft, CheckCircle, Info,
  Clock, FileWarning, ShieldAlert,
} from 'lucide-react'
import type { CaseExtraction, SectionMapping, AssessmentResult } from '../types/case'
import { runAssessment, type AssessmentSummary } from '../lib/assessmentService'
import { OUTCOME_LABELS, ROUTE_LABELS } from '../lib/rulesEngine'
import type { AssessmentOutcome, BailRoute } from '../types/case'

interface AssessmentScreenProps {
  extraction: CaseExtraction
  mappings: SectionMapping[]
  caseId: string
  onProceed: (results: AssessmentResult[], summary: AssessmentSummary) => void
  onBack: () => void
}

const outcomeColors: Record<AssessmentOutcome, string> = {
  potentially_eligible: 'bg-green-100 text-green-800 border-green-200',
  requires_legal_review: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  not_currently_eligible: 'bg-red-100 text-red-800 border-red-200',
  insufficient_information: 'bg-blue-100 text-blue-800 border-blue-200',
}

const outcomeIcons: Record<AssessmentOutcome, React.ReactNode> = {
  potentially_eligible: <CheckCircle className="w-5 h-5 text-green-600" />,
  requires_legal_review: <FileWarning className="w-5 h-5 text-yellow-600" />,
  not_currently_eligible: <AlertCircle className="w-5 h-5 text-red-600" />,
  insufficient_information: <Info className="w-5 h-5 text-blue-600" />,
}

const AssessmentScreen: React.FC<AssessmentScreenProps> = ({
  extraction,
  mappings,
  onProceed,
  onBack,
}) => {
  const [summary] = useState<AssessmentSummary>(() =>
    runAssessment(extraction, mappings, new Date().toISOString().split('T')[0])
  )
  const [isProceeding, setIsProceeding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleProceed = async () => {
    setIsProceeding(true)
    setError(null)
    try {
      await onProceed(summary.results, summary)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to proceed')
    } finally {
      setIsProceeding(false)
    }
  }

  const results = summary.results
  const hasAnyResults = results.length > 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex items-center space-x-3 mb-2">
          <Scale className="w-8 h-8 text-red-600" />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Bail Assessment</h2>
            <p className="text-sm text-gray-600">
              Each bail route is evaluated separately against statutory conditions. The system never
              grants bail or predicts a court decision — it checks conditions and reports what is known.
            </p>
          </div>
        </div>
      </div>

      {/* Draft rules warning */}
      {summary.hasDraftRules && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3">
          <ShieldAlert className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-yellow-800">All rules are in draft status</p>
            <p className="text-sm text-yellow-700 mt-1">
              No rule has been reviewed by a qualified legal person. All results show "Requires Legal Review".
              Rules must be marked reviewed before they can produce an eligibility result.
            </p>
          </div>
        </div>
      )}

      {/* As-of date */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex items-center gap-3">
        <Clock className="w-5 h-5 text-gray-500" />
        <div>
          <span className="text-sm font-medium text-gray-700">Assessment as of: </span>
          <span className="text-sm text-gray-900 font-semibold">{summary.inputs.as_of_date}</span>
        </div>
        <div className="ml-auto text-sm text-gray-500">
          {summary.ruleCount} rules evaluated
        </div>
      </div>

      {/* Assessment Results — one card per route */}
      {hasAnyResults && (
        <div className="space-y-4">
          {results.map((result, idx) => {
            const routeLabel = ROUTE_LABELS[result.route as BailRoute] || result.route
            const outcomeLabel = OUTCOME_LABELS[result.outcome as AssessmentOutcome] || result.outcome

            return (
              <div
                key={`${result.route}-${idx}`}
                className="bg-white rounded-xl shadow-sm border border-gray-200 p-5"
              >
                {/* Route header */}
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900">{routeLabel}</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Rule ID: {result.rule_id} (v{result.rule_version})
                    </p>
                  </div>
                  <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${outcomeColors[result.outcome as AssessmentOutcome] || outcomeColors.requires_legal_review}`}>
                    {outcomeIcons[result.outcome as AssessmentOutcome] || outcomeIcons.requires_legal_review}
                    <span className="text-sm font-medium">{outcomeLabel}</span>
                  </div>
                </div>

                {/* Reasoning */}
                <div className="mb-3">
                  <span className="text-xs font-medium text-gray-500 uppercase">Reasoning</span>
                  <p className="text-sm text-gray-700 mt-1 leading-relaxed">{result.reasoning}</p>
                </div>

                {/* Calculation (if any) */}
                {result.calculation && (
                  <div className="mb-3 bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <span className="text-xs font-medium text-gray-500 uppercase">Calculation</span>
                    <pre className="text-xs text-gray-700 mt-1 whitespace-pre-wrap font-mono">
                      {JSON.stringify(result.calculation, null, 2)}
                    </pre>
                  </div>
                )}

                {/* Conditions grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                  {result.conditions_passed.length > 0 && (
                    <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                      <span className="text-xs font-medium text-green-700 uppercase">Passed</span>
                      <ul className="mt-1 space-y-1">
                        {result.conditions_passed.map((c, i) => (
                          <li key={i} className="text-xs text-green-800 flex items-start gap-1">
                            <CheckCircle className="w-3 h-3 flex-shrink-0 mt-0.5" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {result.conditions_failed.length > 0 && (
                    <div className="bg-red-50 rounded-lg p-3 border border-red-200">
                      <span className="text-xs font-medium text-red-700 uppercase">Failed</span>
                      <ul className="mt-1 space-y-1">
                        {result.conditions_failed.map((c, i) => (
                          <li key={i} className="text-xs text-red-800 flex items-start gap-1">
                            <AlertCircle className="w-3 h-3 flex-shrink-0 mt-0.5" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {result.conditions_unknown.length > 0 && (
                    <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                      <span className="text-xs font-medium text-blue-700 uppercase">Unknown</span>
                      <ul className="mt-1 space-y-1">
                        {result.conditions_unknown.map((c, i) => (
                          <li key={i} className="text-xs text-blue-800 flex items-start gap-1">
                            <Info className="w-3 h-3 flex-shrink-0 mt-0.5" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Exceptions */}
                {result.exceptions_applied.length > 0 && (
                  <div className="mb-3">
                    <span className="text-xs font-medium text-gray-500 uppercase">Exceptions applied</span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {result.exceptions_applied.map((e, i) => (
                        <span key={i} className="text-xs px-2 py-0.5 bg-orange-100 text-orange-800 rounded border border-orange-200">
                          {e}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Missing information */}
                {result.missing_information.length > 0 && (
                  <div className="mb-3">
                    <span className="text-xs font-medium text-gray-500 uppercase">Missing information</span>
                    <ul className="mt-1 space-y-0.5">
                      {result.missing_information.map((m, i) => (
                        <li key={i} className="text-xs text-gray-600 flex items-start gap-1">
                          <Info className="w-3 h-3 flex-shrink-0 mt-0.5 text-gray-400" />
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Sources */}
                {result.sources.length > 0 && (
                  <div className="pt-2 border-t border-gray-100">
                    <span className="text-xs font-medium text-gray-500 uppercase">Sources</span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {result.sources.map((s, i) => (
                        <span key={i} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-700 rounded border border-gray-200">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* No results */}
      {!hasAnyResults && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-yellow-800">
            No assessment results were produced. This may happen if no sections were mapped.
            Go back to section mapping to add sections, or proceed to the report with no assessment.
          </p>
        </div>
      )}

      {/* Disclaimer */}
      <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg flex items-start space-x-3">
        <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-yellow-800">
          This assessment is based on draft rules and confirmed case data. It does not predict any court
          decision. "Not currently eligible" under one provision does not mean bail is not available —
          other routes may exist. A lawyer must review this assessment before any application is filed.
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-4">
        <button
          onClick={onBack}
          className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center space-x-2"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back to Section Mapping</span>
        </button>
        <button
          onClick={handleProceed}
          disabled={isProceeding}
          className="flex-1 bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
        >
          {isProceeding ? (
            <>Processing...</>
          ) : (
            <>
              <CheckCircle className="w-5 h-5" />
              <span>Proceed to Report</span>
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </div>
    </div>
  )
}

export default AssessmentScreen
