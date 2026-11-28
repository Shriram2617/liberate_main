import React, { useState } from 'react'
import {
  Scale, AlertCircle, FileText, BookOpen, ArrowRight, ArrowLeft,
  CheckCircle, Info, ExternalLink, Tag, Gavel,
} from 'lucide-react'
import type { CaseExtraction, SectionMapping } from '../types/case'
import { mapSections, type SectionMappingResult } from '../lib/legal/sectionMappingService'

interface SectionMappingScreenProps {
  extraction: CaseExtraction
  ocrText: string
  caseId: string
  onProceed: (mappings: SectionMapping[], framework: string) => void
  onBack: () => void
}

const bailableColors: Record<string, string> = {
  bailable: 'bg-green-100 text-green-800 border-green-200',
  non_bailable: 'bg-red-100 text-red-800 border-red-200',
  unknown: 'bg-gray-100 text-gray-600 border-gray-200',
}

const cognizableColors: Record<string, string> = {
  cognizable: 'bg-orange-100 text-orange-800 border-orange-200',
  non_cognizable: 'bg-blue-100 text-blue-800 border-blue-200',
  unknown: 'bg-gray-100 text-gray-600 border-gray-200',
}

const flagLabels: Record<string, string> = {
  unmapped: 'Unmapped — No verified source',
  framework_mismatch: 'Framework mismatch',
  needs_legal_review: 'Needs legal review',
  has_sub_sections: 'Has sub-sections',
  read_with: 'Read-with provision',
  attempt: 'Attempt',
  abetment: 'Abetment',
  common_intention: 'Common intention',
  special_act_restriction: 'Special Act restriction',
}

const frameworkLabels: Record<string, string> = {
  IPC: 'IPC (Indian Penal Code, 1860)',
  BNS: 'BNS (Bharatiya Nyaya Sanhita, 2023)',
  mixed: 'Mixed — needs legal review',
  unknown: 'Unknown — offence date missing',
}

const SectionMappingScreen: React.FC<SectionMappingScreenProps> = ({
  extraction,
  ocrText,
  onProceed,
  onBack,
}) => {
  const [result] = useState<SectionMappingResult>(() => mapSections(extraction, ocrText))
  const [isProceeding, setIsProceeding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleProceed = async () => {
    setIsProceeding(true)
    setError(null)
    try {
      await onProceed(result.mappings, result.framework)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to proceed')
    } finally {
      setIsProceeding(false)
    }
  }

  const hasMappings = result.mappings.length > 0
  const hasUnmapped = result.unmappedSections.length > 0
  const hasFlags = result.mappings.some((m) => m.flags.length > 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex items-center space-x-3 mb-2">
          <Scale className="w-8 h-8 text-red-600" />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Section Mapping</h2>
            <p className="text-sm text-gray-600">
              Each extracted section is matched against a verified legal database. Sections not in the database are flagged for legal review.
            </p>
          </div>
        </div>
      </div>

      {/* Legal Framework */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <Gavel className="w-5 h-5 text-red-600" />
          <h3 className="text-lg font-semibold text-gray-900">Applicable Legal Framework</h3>
        </div>
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <p className="text-lg font-semibold text-gray-900">
            {frameworkLabels[result.framework] || result.framework}
          </p>
          <div className="mt-3 space-y-2">
            {result.frameworkNotes.map((note, i) => (
              <div key={i} className="flex items-start space-x-2">
                <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-gray-700">{note}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mapped Sections */}
      {hasMappings && (
        <div className="space-y-4">
          {result.mappings.map((mapping, idx) => (
            <div
              key={`${mapping.act}-${mapping.section_number}-${idx}`}
              className="bg-white rounded-xl shadow-sm border border-gray-200 p-5"
            >
              {/* Section header */}
              <div className="flex items-start justify-between gap-4 mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg font-bold text-gray-900">
                      {mapping.act} s.{mapping.section_number}
                    </span>
                    {mapping.sub_sections.length > 0 && (
                      <span className="text-sm text-gray-500">
                        {mapping.sub_sections.join('')}
                      </span>
                    )}
                    {mapping.read_with.length > 0 && (
                      <span className="text-sm text-gray-500">
                        r/w {mapping.read_with.join(', ')}
                      </span>
                    )}
                  </div>
                  {mapping.ipc_bns_equivalent && (
                    <p className="text-xs text-gray-500 mt-1">
                      Equivalent: {mapping.ipc_bns_equivalent}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1 items-end">
                  <span className={`text-xs px-2 py-0.5 rounded border ${bailableColors[mapping.bailable] || bailableColors.unknown}`}>
                    {mapping.bailable === 'bailable' ? 'Bailable' : mapping.bailable === 'non_bailable' ? 'Non-bailable' : 'Bailability unknown'}
                  </span>
                  <span className={`text-xs px-2 py-0.5 rounded border ${cognizableColors[mapping.cognizable] || cognizableColors.unknown}`}>
                    {mapping.cognizable === 'cognizable' ? 'Cognizable' : mapping.cognizable === 'non_cognizable' ? 'Non-cognizable' : 'Cognizability unknown'}
                  </span>
                </div>
              </div>

              {/* Description and punishment */}
              <div className="space-y-2 mb-3">
                <div>
                  <span className="text-xs font-medium text-gray-500 uppercase">Description</span>
                  <p className="text-sm text-gray-700 mt-0.5">{mapping.official_description}</p>
                </div>
                <div>
                  <span className="text-xs font-medium text-gray-500 uppercase">Punishment</span>
                  <p className="text-sm text-gray-700 mt-0.5">{mapping.punishment}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-xs font-medium text-gray-500 uppercase">Triable by</span>
                    <p className="text-sm text-gray-700 mt-0.5">{mapping.triable_court}</p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-gray-500 uppercase">Bail provision</span>
                    <p className="text-sm text-gray-700 mt-0.5">{mapping.bail_provision}</p>
                  </div>
                </div>
              </div>

              {/* Source */}
              {mapping.source_url && (
                <div className="flex items-center gap-2 mb-3">
                  <BookOpen className="w-4 h-4 text-green-600" />
                  <a
                    href={mapping.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:text-blue-800 underline flex items-center gap-1"
                  >
                    Verified source <ExternalLink className="w-3 h-3" />
                  </a>
                  {mapping.effective_date && (
                    <span className="text-xs text-gray-400">
                      Effective: {mapping.effective_date}
                    </span>
                  )}
                </div>
              )}
              {!mapping.source_url && (
                <div className="flex items-center gap-2 mb-3">
                  <AlertCircle className="w-4 h-4 text-yellow-600" />
                  <span className="text-xs text-yellow-700">No verified source available</span>
                </div>
              )}

              {/* Flags */}
              {mapping.flags.length > 0 && (
                <div className="flex items-start gap-2 flex-wrap pt-2 border-t border-gray-100">
                  <Tag className="w-4 h-4 text-gray-400 mt-0.5" />
                  {mapping.flags.map((flag) => (
                    <span
                      key={flag}
                      className={`text-xs px-2 py-0.5 rounded border ${
                        flag === 'unmapped' || flag === 'needs_legal_review' || flag === 'framework_mismatch' || flag === 'special_act_restriction'
                          ? 'bg-yellow-100 text-yellow-800 border-yellow-200'
                          : 'bg-gray-100 text-gray-600 border-gray-200'
                      }`}
                    >
                      {flagLabels[flag] || flag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* No sections extracted */}
      {!hasMappings && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-yellow-800">No sections were extracted</p>
            <p className="text-sm text-yellow-700 mt-1">
              No legal sections were found in the extracted data. You can go back to the review screen
              and manually add sections under the "Legal Sections" group, or proceed without section mapping
              (the rules engine will flag insufficient information).
            </p>
          </div>
        </div>
      )}

      {/* Unmapped sections */}
      {hasUnmapped && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-yellow-800">
              Unmapped sections: {result.unmappedSections.join(', ')}
            </p>
            <p className="text-sm text-yellow-700 mt-1">
              These sections are not in the verified database. A lawyer must verify the correct Act, section number,
              classification and bail provision. The rules engine will mark these as "requires legal review".
            </p>
          </div>
        </div>
      )}

      {/* Covered sections info */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <FileText className="w-5 h-5 text-green-600" />
          <h3 className="text-lg font-semibold text-gray-900">What This Database Covers</h3>
        </div>
        <p className="text-sm text-gray-600 mb-3">
          This is a small, fully verified starting set. Sections not listed here are flagged as unmapped.
        </p>
        <div className="flex flex-wrap gap-2">
          {result.coveredSectionsList.map((s) => (
            <span key={s} className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded border border-gray-200">
              {s}
            </span>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg flex items-start space-x-3">
        <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-yellow-800">
          IPC↔BNS mapping is informational. Not every section has a one-to-one equivalent.
          {hasFlags && ' Some sections have flags that require attention before proceeding.'}
          The court alone decides bail. This mapping does not predict any court decision.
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
          <span>Back to Review</span>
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
              <span>Proceed to Bail Assessment</span>
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </div>
    </div>
  )
}

export default SectionMappingScreen
