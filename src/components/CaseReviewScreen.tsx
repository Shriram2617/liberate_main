import React, { useState } from 'react'
import {
  CheckCircle, AlertCircle, Edit2, Save, X, ChevronDown, ChevronUp,
  FileText, ClipboardCheck, ArrowRight, Info,
} from 'lucide-react'
import type { CaseExtraction, ExtractedField, FieldStatus, Confidence } from '../types/case'

interface CaseReviewScreenProps {
  extraction: CaseExtraction
  ocrText: string
  onConfirm: (confirmed: CaseExtraction) => Promise<void>
  onBack: () => void
}

interface GroupConfig {
  key: keyof CaseExtraction
  label: string
  fields: Array<{ key: string; label: string; type: 'text' | 'date' | 'list' }>
}

const GROUPS: GroupConfig[] = [
  {
    key: 'case',
    label: 'Case Details',
    fields: [
      { key: 'fir_number', label: 'FIR Number', type: 'text' },
      { key: 'police_station', label: 'Police Station', type: 'text' },
      { key: 'district', label: 'District', type: 'text' },
      { key: 'state', label: 'State', type: 'text' },
      { key: 'registration_date', label: 'Registration Date', type: 'date' },
      { key: 'other_identifiers', label: 'Other Identifiers', type: 'text' },
    ],
  },
  {
    key: 'parties',
    label: 'Parties',
    fields: [
      { key: 'accused', label: 'Accused', type: 'text' },
      { key: 'complainant', label: 'Complainant', type: 'text' },
      { key: 'victim', label: 'Victim', type: 'text' },
      { key: 'others', label: 'Others', type: 'text' },
    ],
  },
  {
    key: 'legal',
    label: 'Legal Sections',
    fields: [
      { key: 'acts', label: 'Acts', type: 'list' },
      { key: 'sections', label: 'Sections', type: 'list' },
      { key: 'offence_descriptions', label: 'Offence Descriptions', type: 'list' },
    ],
  },
  {
    key: 'facts',
    label: 'Facts',
    fields: [
      { key: 'incident_date', label: 'Incident Date', type: 'date' },
      { key: 'incident_place', label: 'Incident Place', type: 'text' },
      { key: 'allegations', label: 'Allegations', type: 'text' },
      { key: 'important_facts', label: 'Important Facts', type: 'text' },
      { key: 'evidence', label: 'Evidence', type: 'text' },
      { key: 'witnesses', label: 'Witnesses', type: 'text' },
    ],
  },
  {
    key: 'bail',
    label: 'Bail-Related Information',
    fields: [
      { key: 'arrest_date', label: 'Arrest Date', type: 'date' },
      { key: 'first_remand_date', label: 'First Remand Date', type: 'date' },
      { key: 'custody_start', label: 'Custody Start Date', type: 'date' },
      { key: 'custody_breaks', label: 'Custody Breaks', type: 'text' },
      { key: 'charge_sheet_date', label: 'Charge Sheet Date', type: 'date' },
      { key: 'prior_convictions', label: 'Prior Convictions', type: 'text' },
      { key: 'other_pending_cases', label: 'Other Pending Cases', type: 'text' },
      { key: 'previous_bail_orders', label: 'Previous Bail Orders', type: 'text' },
      { key: 'conditions', label: 'Conditions', type: 'text' },
      { key: 'age_of_accused', label: 'Age of Accused', type: 'text' },
    ],
  },
]

const statusColors: Record<FieldStatus, string> = {
  found: 'bg-green-100 text-green-800 border-green-200',
  not_mentioned: 'bg-gray-100 text-gray-500 border-gray-200',
  needs_verification: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  manual_entry: 'bg-blue-100 text-blue-800 border-blue-200',
}

const statusLabels: Record<FieldStatus, string> = {
  found: 'Found',
  not_mentioned: 'Not Mentioned',
  needs_verification: 'Needs Verification',
  manual_entry: 'Manual Entry',
}

const confidenceLabels: Record<Confidence, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

const CaseReviewScreen: React.FC<Omit<CaseReviewScreenProps, 'language'>> = ({
  extraction: initialExtraction,
  ocrText,
  onConfirm,
  onBack,
}) => {
  const [extraction, setExtraction] = useState<CaseExtraction>(initialExtraction)
  const [editingField, setEditingField] = useState<string | null>(null)
  const [editValue, setEditValue] = useState<string>('')
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    new Set(['case', 'legal', 'bail'])
  )
  const [isConfirming, setIsConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const startEdit = (groupKey: string, fieldKey: string, currentValue: string) => {
    setEditingField(`${groupKey}.${fieldKey}`)
    setEditValue(currentValue)
  }

  const cancelEdit = () => {
    setEditingField(null)
    setEditValue('')
  }

  const saveEdit = (groupKey: string, fieldKey: string, isList: boolean) => {
    setExtraction((prev) => {
      const updated = { ...prev }
      const group = { ...updated[groupKey] }
      const field = { ...(group as Record<string, ExtractedField>)[fieldKey] }

      if (isList) {
        const items = editValue.split(',').map((s) => s.trim()).filter(Boolean)
        field.value = items as any
        field.extracted_value = field.extracted_value
        field.corrected_value = items as any
        field.status = items.length > 0 ? 'manual_entry' : 'not_mentioned'
        field.supplied_by = 'user'
      } else {
        field.value = editValue as any
        field.corrected_value = editValue as any
        field.status = editValue ? 'manual_entry' : 'not_mentioned'
        field.supplied_by = 'user'
      }

      ;(group as Record<string, ExtractedField>)[fieldKey] = field
      ;(updated as Record<string, any>)[groupKey] = group
      return updated
    })
    setEditingField(null)
    setEditValue('')
  }

  const handleConfirm = async () => {
    setIsConfirming(true)
    setConfirmError(null)
    try {
      await onConfirm(extraction)
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Failed to confirm extraction')
    } finally {
      setIsConfirming(false)
    }
  }

  // Count field statuses
  const stats = {
    found: 0,
    needsVerification: 0,
    notMentioned: 0,
    manualEntry: 0,
  }
  for (const group of GROUPS) {
    for (const fieldConfig of group.fields) {
      const field = (extraction[group.key] as Record<string, ExtractedField>)[fieldConfig.key]
      if (field) {
        if (field.status === 'found') stats.found++
        else if (field.status === 'needs_verification') stats.needsVerification++
        else if (field.status === 'not_mentioned') stats.notMentioned++
        else if (field.status === 'manual_entry') stats.manualEntry++
      }
    }
  }

  const renderField = (
    groupKey: string,
    fieldKey: string,
    label: string,
    type: 'text' | 'date' | 'list'
  ) => {
    const field = (extraction[groupKey] as Record<string, ExtractedField>)[fieldKey]
    if (!field) return null

    const fieldId = `${groupKey}.${fieldKey}`
    const isEditing = editingField === fieldId
    const isList = type === 'list'
    const displayValue = isList
      ? (field.value as string[] | null)?.join(', ') || ''
      : (field.value as string | null) || ''

    return (
      <div key={fieldId} className="border-b border-gray-100 last:border-b-0 py-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-medium text-gray-700">{label}</span>
              <span className={`text-xs px-2 py-0.5 rounded border ${statusColors[field.status]}`}>
                {statusLabels[field.status]}
              </span>
              {field.status === 'found' && (
                <span className="text-xs text-gray-400">
                  ({confidenceLabels[field.confidence]})
                </span>
              )}
            </div>

            {isEditing ? (
              <div className="flex gap-2 mt-1">
                <input
                  type={type === 'date' ? 'date' : 'text'}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600 focus:border-transparent"
                  autoFocus
                  placeholder={isList ? 'Enter values separated by commas' : 'Enter value'}
                />
                <button
                  onClick={() => saveEdit(groupKey, fieldKey, isList)}
                  className="p-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  <Save className="w-4 h-4" />
                </button>
                <button
                  onClick={cancelEdit}
                  className="p-2 bg-gray-200 text-gray-600 rounded-lg hover:bg-gray-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <p className={`text-sm ${field.value ? 'text-gray-900' : 'text-gray-500 italic'}`}>
                  {displayValue || (field.status === 'needs_verification' ? 'UNKNOWN — needs verification' : 'UNKNOWN — not mentioned in FIR')}
                </p>
                {field.source_passage && (
                  <p className="text-xs text-gray-400 mt-1 italic">
                    Source: "{field.source_passage.substring(0, 150)}{field.source_passage.length > 150 ? '...' : ''}"
                  </p>
                )}
              </>
            )}
          </div>

          {!isEditing && (
            <button
              onClick={() => startEdit(groupKey, fieldKey, displayValue)}
              className="text-gray-400 hover:text-red-600 transition-colors flex-shrink-0"
              title="Edit value"
            >
              <Edit2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderGroup = (group: GroupConfig) => {
    const isExpanded = expandedGroups.has(group.key as string)

    return (
      <div key={group.key as string} className="bg-white rounded-xl shadow-sm border border-gray-200">
        <button
          onClick={() => toggleGroup(group.key as string)}
          className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors rounded-xl"
        >
          <div className="flex items-center space-x-3">
            <ClipboardCheck className="w-5 h-5 text-red-600" />
            <h3 className="text-lg font-semibold text-gray-900">{group.label}</h3>
          </div>
          {isExpanded ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
        </button>

        {isExpanded && (
          <div className="px-4 pb-4">
            {group.fields.map((fieldConfig) =>
              renderField(group.key as string, fieldConfig.key, fieldConfig.label, fieldConfig.type)
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <ClipboardCheck className="w-8 h-8 text-red-600" />
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Review Extracted Information</h2>
              <p className="text-sm text-gray-600">
                Please review the extracted fields below. Correct any errors and add missing information before proceeding.
              </p>
            </div>
          </div>
        </div>

        {/* Stats Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span className="text-xs font-medium text-green-800">Found</span>
            </div>
            <p className="text-2xl font-bold text-green-700 mt-1">{stats.found}</p>
          </div>
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-yellow-600" />
              <span className="text-xs font-medium text-yellow-800">Verify</span>
            </div>
            <p className="text-2xl font-bold text-yellow-700 mt-1">{stats.needsVerification}</p>
          </div>
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <Info className="w-4 h-4 text-gray-500" />
              <span className="text-xs font-medium text-gray-700">Not Mentioned</span>
            </div>
            <p className="text-2xl font-bold text-gray-600 mt-1">{stats.notMentioned}</p>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-center space-x-2">
              <Edit2 className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-medium text-blue-800">Manual Entry</span>
            </div>
            <p className="text-2xl font-bold text-blue-700 mt-1">{stats.manualEntry}</p>
          </div>
        </div>
      </div>

      {/* Bail info notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start space-x-3">
        <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm text-blue-800 font-medium">
            Most bail-related information is not in an FIR
          </p>
          <p className="text-sm text-blue-700 mt-1">
            Fields like arrest date, remand date, and custody start are usually found in remand orders and charge sheets.
            Please enter these manually if you have the information, or upload additional documents later.
          </p>
        </div>
      </div>

      {/* Field Groups */}
      {GROUPS.map((group) => renderGroup(group))}

      {/* OCR Text Reference */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-2 mb-3">
          <FileText className="w-5 h-5 text-green-600" />
          <h3 className="text-lg font-semibold text-gray-900">OCR Text (for reference)</h3>
        </div>
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 max-h-64 overflow-y-auto">
          <pre className="text-xs text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
            {ocrText}
          </pre>
        </div>
      </div>

      {/* Confirm Error */}
      {confirmError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{confirmError}</p>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-4">
        <button
          onClick={onBack}
          className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
        >
          Back to OCR
        </button>
        <button
          onClick={handleConfirm}
          disabled={isConfirming}
          className="flex-1 bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
        >
          {isConfirming ? (
            <>Confirming...</>
          ) : (
            <>
              <CheckCircle className="w-5 h-5" />
              <span>Confirm and Proceed to Section Mapping</span>
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </div>

      {/* Disclaimer */}
      <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg flex items-start space-x-3">
        <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-yellow-800">
          No legal assessment will run on unconfirmed data. By confirming, you verify that the extracted information
          has been reviewed. Both the original extracted values and your corrections are saved.
        </p>
      </div>
    </div>
  )
}

export default CaseReviewScreen
