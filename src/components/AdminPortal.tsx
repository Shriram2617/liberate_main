import React, { useState, useEffect, useCallback } from 'react'
import {
  ArrowLeft, Shield, Loader2, AlertCircle, CheckCircle, Clock, XCircle,
  Scale, BookOpen, ScrollText, Plus, Send, Users, RefreshCw,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthScreen from './AuthScreen'
import {
  isAdmin, getBailRules, createBailRule, updateBailRule, publishBailRule,
  getLegalSources, createLegalSource, getAllLawyers, setLawyerVerification,
  getAuditLogs,
  type BailRuleRow, type LegalSourceRow, type AdminLawyerRow, type AuditLogRow,
  type RuleReviewStatus, type BailRoute,
} from '../lib/adminService'

interface AdminPortalProps {
  onBack: () => void
}

const ROUTE_LABELS: Record<BailRoute, string> = {
  bailable_s478: 's.478 — Bailable offence',
  non_bailable_s480: 's.480 — Non-bailable (discretionary)',
  default_bail_s187: 's.187(3) — Default bail',
  max_detention_s479: 's.479 — Maximum detention',
  anticipatory_s482: 's.482 — Anticipatory bail',
  sessions_hc_s483: 's.483 — Sessions / High Court',
}

const STATUS_BADGE: Record<RuleReviewStatus, { label: string; cls: string; icon: React.ReactNode }> = {
  draft: { label: 'Draft', cls: 'bg-gray-100 text-gray-700 border-gray-200', icon: <Clock className="w-3 h-3" /> },
  in_review: { label: 'In Review', cls: 'bg-blue-100 text-blue-800 border-blue-200', icon: <RefreshCw className="w-3 h-3" /> },
  reviewed: { label: 'Reviewed', cls: 'bg-yellow-100 text-yellow-800 border-yellow-200', icon: <CheckCircle className="w-3 h-3" /> },
  published: { label: 'Published', cls: 'bg-green-100 text-green-800 border-green-200', icon: <Shield className="w-3 h-3" /> },
}

const AdminPortal: React.FC<AdminPortalProps> = ({ onBack }) => {
  const { user } = useAuth()
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [tab, setTab] = useState<'rules' | 'sources' | 'lawyers' | 'audit'>('rules')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [rules, setRules] = useState<BailRuleRow[]>([])
  const [sources, setSources] = useState<LegalSourceRow[]>([])
  const [lawyers, setLawyers] = useState<AdminLawyerRow[]>([])
  const [logs, setLogs] = useState<AuditLogRow[]>([])

  useEffect(() => {
    if (!user) {
      setAdmin(null)
      return
    }
    ;(async () => {
      setAdmin(await isAdmin())
    })()
  }, [user])

  const loadAll = useCallback(async () => {
    if (admin !== true) return
    setBusy(true)
    setError(null)
    try {
      const [r, s, l, a] = await Promise.all([
        getBailRules(), getLegalSources(), getAllLawyers(), getAuditLogs(),
      ])
      setRules(r); setSources(s); setLawyers(l); setLogs(a)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data')
    } finally {
      setBusy(false)
    }
  }, [admin])

  useEffect(() => { loadAll() }, [loadAll])

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-5xl mx-auto px-4">
          <button onClick={onBack} className="flex items-center space-x-2 text-red-600 hover:text-red-700 font-semibold mb-8">
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Home</span>
          </button>
          <AuthScreen language="en" onBack={onBack} />
        </div>
      </div>
    )
  }

  if (admin === null) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-red-600 animate-spin" />
      </div>
    )
  }

  if (!admin) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-2xl mx-auto px-4">
          <button onClick={onBack} className="flex items-center space-x-2 text-red-600 hover:text-red-700 font-semibold mb-8">
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Home</span>
          </button>
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <Shield className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Admin Access Required</h1>
            <p className="text-gray-600">
              This portal is restricted to platform administrators. Your account is not on the
              admin list. Ask the project owner to add your user id to the admins table.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const handlePublish = async (rule: BailRuleRow) => {
    setBusy(true)
    setError(null)
    try {
      const reviewer = user.email || 'admin'
      if (rule.review_status === 'draft') {
        await updateBailRule(rule.id, { review_status: 'in_review' })
        await publishBailRule(rule.id, reviewer)
      } else {
        await publishBailRule(rule.id, reviewer)
      }
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish rule')
    } finally {
      setBusy(false)
    }
  }

  const handleSetReviewStatus = async (rule: BailRuleRow, status: RuleReviewStatus) => {
    setBusy(true)
    setError(null)
    try {
      await updateBailRule(rule.id, { review_status: status })
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update rule')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4">
        <button onClick={onBack} className="flex items-center space-x-2 text-red-600 hover:text-red-700 font-semibold mb-6">
          <ArrowLeft className="w-5 h-5" />
          <span>Back to Home</span>
        </button>

        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Admin Portal</h1>
          <p className="text-xl text-gray-600">Rule management, legal sources, lawyer verification</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-700 font-medium">{error}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-6">
          {([
            ['rules', 'Bail Rules', <ScrollText className="w-4 h-4" key="r" />],
            ['sources', 'Legal Sources', <BookOpen className="w-4 h-4" key="s" />],
            ['lawyers', 'Lawyer Verification', <Users className="w-4 h-4" key="l" />],
            ['audit', 'Audit Log', <ScrollText className="w-4 h-4" key="a" />],
          ] as const).map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors ${
                tab === key ? 'bg-red-600 text-white' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>

        {busy && <div className="mb-4 text-sm text-gray-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Working...</div>}

        {tab === 'rules' && (
          <RulesTab
            rules={rules}
            onPublish={handlePublish}
            onSetStatus={handleSetReviewStatus}
            onCreated={loadAll}
            busy={busy}
          />
        )}
        {tab === 'sources' && (
          <SourcesTab sources={sources} onCreated={loadAll} busy={busy} />
        )}
        {tab === 'lawyers' && (
          <LawyersTab lawyers={lawyers} onToggle={async (id, v) => {
            setBusy(true); setError(null)
            try { await setLawyerVerification(id, v); await loadAll() }
            catch (err) { setError(err instanceof Error ? err.message : 'Failed') }
            finally { setBusy(false) }
          }} busy={busy} />
        )}
        {tab === 'audit' && <AuditTab logs={logs} />}
      </div>
    </div>
  )
}

// ---- Rules tab ----

const RulesTab: React.FC<{
  rules: BailRuleRow[]
  onPublish: (r: BailRuleRow) => void
  onSetStatus: (r: BailRuleRow, s: RuleReviewStatus) => void
  onCreated: () => void
  busy: boolean
}> = ({ rules, onPublish, onSetStatus, onCreated, busy }) => {
  const [showForm, setShowForm] = useState(false)
  const [detail, setDetail] = useState<BailRuleRow | null>(null)

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">
          Only rules marked <strong>published</strong> may produce an eligibility result. Published rules are immutable — a new version must be created to change one.
        </p>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 flex items-center gap-2 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> New Rule
        </button>
      </div>

      {showForm && (
        <RuleForm onCreated={(r) => { setShowForm(false); onCreated() }} />
      )}

      {rules.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
          <Scale className="w-10 h-10 text-gray-400 mx-auto mb-3" />
          <p className="text-gray-600">No rules registered yet. The client rules engine uses its own code-defined draft rules; this registry governs reviewed versions.</p>
        </div>
      ) : (
        rules.map((rule) => {
          const badge = STATUS_BADGE[rule.review_status]
          return (
            <div key={rule.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-bold text-gray-900">{ROUTE_LABELS[rule.route] || rule.route}</span>
                    <span className={`text-xs px-2 py-0.5 rounded border flex items-center gap-1 ${badge.cls}`}>
                      {badge.icon} {badge.label}
                    </span>
                    <span className="text-xs text-gray-500">v{rule.version}</span>
                  </div>
                  <p className="text-sm text-gray-600">{rule.act} · s.{rule.section} · effective {rule.effective_from}{rule.effective_to ? ` to ${rule.effective_to}` : ''}</p>
                  {rule.reviewer && <p className="text-xs text-gray-500 mt-1">Reviewer: {rule.reviewer} · {rule.review_date}</p>}
                </div>
                <div className="flex gap-2">
                  {rule.review_status !== 'published' && (
                    <>
                      <button onClick={() => setDetail(detail?.id === rule.id ? null : rule)} className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-xs hover:bg-gray-50">
                        {detail?.id === rule.id ? 'Hide' : 'Edit'}
                      </button>
                      {rule.review_status === 'draft' && (
                        <button disabled={busy} onClick={() => onSetStatus(rule, 'in_review')} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs hover:bg-blue-700">
                          Send for Review
                        </button>
                      )}
                      {(rule.review_status === 'in_review' || rule.review_status === 'reviewed') && (
                        <button disabled={busy} onClick={() => onPublish(rule)} className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs hover:bg-green-700 flex items-center gap-1">
                          <Send className="w-3 h-3" /> Publish
                        </button>
                      )}
                    </>
                  )}
                  {rule.review_status === 'published' && (
                    <span className="text-xs text-gray-400 italic flex items-center gap-1">
                      <XCircle className="w-3 h-3" /> Immutable
                    </span>
                  )}
                </div>
              </div>

              {detail?.id === rule.id && rule.review_status !== 'published' && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <RuleForm existing={rule} onCreated={onCreated} />
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}

// ---- Rule create/edit form (JSON fields for structured data) ----

const RuleForm: React.FC<{ existing?: BailRuleRow; onCreated: () => void }> = ({ existing, onCreated }) => {
  const [form, setForm] = useState({
    route: (existing?.route || 'bailable_s478') as BailRoute,
    act: existing?.act || 'BNSS',
    section: existing?.section || '',
    version: existing?.version || 1,
    effectiveFrom: existing?.effective_from || new Date().toISOString().slice(0, 10),
    effectiveTo: existing?.effective_to || '',
    explanationTemplate: existing?.explanation_template || '',
    conditions: JSON.stringify(existing?.conditions ?? {}, null, 2),
    logic: JSON.stringify(existing?.logic ?? {}, null, 2),
    requiredInputs: (existing?.required_inputs || []).join(', '),
    exceptions: (existing?.exceptions || []).join(', '),
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    let conditions: Record<string, unknown>
    let logic: Record<string, unknown>
    try {
      conditions = JSON.parse(form.conditions || '{}')
    } catch { setError('Conditions must be valid JSON'); return }
    try {
      logic = JSON.parse(form.logic || '{}')
    } catch { setError('Logic must be valid JSON'); return }

    setSaving(true)
    try {
      const payload = {
        route: form.route,
        act: form.act,
        section: form.section,
        version: Number(form.version) || 1,
        conditions,
        logic,
        required_inputs: form.requiredInputs.split(',').map((s) => s.trim()).filter(Boolean),
        exceptions: form.exceptions.split(',').map((s) => s.trim()).filter(Boolean),
        effective_from: form.effectiveFrom,
        effective_to: form.effectiveTo || null,
        explanation_template: form.explanationTemplate,
      }
      if (existing) {
        await updateBailRule(existing.id, payload)
      } else {
        await createBailRule(payload)
      }
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save rule')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-gray-50 rounded-lg p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="text-xs font-medium text-gray-700">Route</label>
          <select value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value as BailRoute })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm">
            {Object.entries(ROUTE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-700">Act</label>
          <input type="text" required value={form.act} onChange={(e) => setForm({ ...form, act: e.target.value })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-700">Section</label>
          <input type="text" required value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })}
            placeholder="e.g. 478" className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-700">Version</label>
          <input type="number" min={1} value={form.version} onChange={(e) => setForm({ ...form, version: Number(e.target.value) })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-gray-700">Effective From</label>
          <input type="date" required value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-700">Effective To (optional)</label>
          <input type="date" value={form.effectiveTo} onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-gray-700">Conditions (JSON)</label>
          <textarea value={form.conditions} onChange={(e) => setForm({ ...form, conditions: e.target.value })} rows={4}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-700">Logic (JSON)</label>
          <textarea value={form.logic} onChange={(e) => setForm({ ...form, logic: e.target.value })} rows={4}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-gray-700">Required Inputs (comma-separated)</label>
          <input type="text" value={form.requiredInputs} onChange={(e) => setForm({ ...form, requiredInputs: e.target.value })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-700">Exceptions (comma-separated)</label>
          <input type="text" value={form.exceptions} onChange={(e) => setForm({ ...form, exceptions: e.target.value })}
            className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>
      <div>
        <label className="text-xs font-medium text-gray-700">Explanation Template</label>
        <textarea value={form.explanationTemplate} onChange={(e) => setForm({ ...form, explanationTemplate: e.target.value })} rows={2}
          className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={saving}
        className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50">
        {saving ? 'Saving...' : existing ? 'Save Changes' : 'Create Draft Rule'}
      </button>
    </form>
  )
}

// ---- Sources tab ----

const SourcesTab: React.FC<{ sources: LegalSourceRow[]; onCreated: () => void; busy: boolean }> = ({ sources, onCreated }) => {
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({
    act: '', section: '', passage: '', url: '', version: '1.0',
    effectiveDate: '', verificationDate: new Date().toISOString().slice(0, 10),
    verifiedBy: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      await createLegalSource({
        act: form.act,
        section: form.section,
        passage: form.passage,
        url: form.url,
        version: form.version,
        effective_date: form.effectiveDate || null,
        verification_date: form.verificationDate || null,
        verified_by: form.verifiedBy || null,
      })
      setShowForm(false)
      setForm({ act: '', section: '', passage: '', url: '', version: '1.0', effectiveDate: '', verificationDate: new Date().toISOString().slice(0, 10), verifiedBy: '' })
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save source')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">Verified statutory sources. Every legal statement shown to users must link to one of these.</p>
        <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 flex items-center gap-2 flex-shrink-0">
          <Plus className="w-4 h-4" /> New Source
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="text" required placeholder="Act (e.g. BNSS, 2023)" value={form.act}
              onChange={(e) => setForm({ ...form, act: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <input type="text" required placeholder="Section" value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <input type="text" required placeholder="Version" value={form.version}
              onChange={(e) => setForm({ ...form, version: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <input type="url" required placeholder="Official URL" value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          </div>
          <textarea required placeholder="Exact passage from the official text" value={form.passage} rows={3}
            onChange={(e) => setForm({ ...form, passage: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-700">Effective Date</label>
              <input type="date" value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700">Verification Date</label>
              <input type="date" value={form.verificationDate} onChange={(e) => setForm({ ...form, verificationDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700">Verified By</label>
              <input type="text" placeholder="Reviewer name" value={form.verifiedBy}
                onChange={(e) => setForm({ ...form, verifiedBy: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={saving}
            className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Source'}
          </button>
        </form>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        {sources.length === 0 ? (
          <p className="text-gray-500 text-center py-6">No legal sources stored yet.</p>
        ) : (
          <div className="space-y-3">
            {sources.map((s) => (
              <div key={s.id} className="border-b border-gray-100 last:border-b-0 pb-3 last:pb-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-gray-900 text-sm">{s.act} · s.{s.section}</span>
                  <span className="text-xs text-gray-500">v{s.version}</span>
                  {s.verification_date && (
                    <span className="text-xs px-2 py-0.5 bg-green-100 text-green-800 rounded border border-green-200">
                      Verified {s.verification_date}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-700 mt-1 line-clamp-2">{s.passage}</p>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline break-all">{s.url}</a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ---- Lawyers tab ----

const LawyersTab: React.FC<{
  lawyers: AdminLawyerRow[]
  onToggle: (id: string, verified: boolean) => void
  busy: boolean
}> = ({ lawyers, onToggle, busy }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
    <p className="text-sm text-gray-600 mb-4">
      Lawyers see no case until their registration is verified here.
    </p>
    {lawyers.length === 0 ? (
      <p className="text-gray-500 text-center py-6">No lawyer registrations yet.</p>
    ) : (
      <div className="space-y-3">
        {lawyers.map((l) => (
          <div key={l.id} className="border border-gray-200 rounded-lg p-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-gray-900 text-sm">{l.name}</span>
                {l.is_verified ? (
                  <span className="text-xs px-2 py-0.5 bg-green-100 text-green-800 rounded border border-green-200 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Verified
                  </span>
                ) : (
                  <span className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded border border-yellow-200 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Pending
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-600 mt-1">
                Enrolment: {l.bar_enrolment_number}{l.bar_council ? ` · ${l.bar_council}` : ''}
                {l.state ? ` · ${l.state}` : ''}{l.district ? `, ${l.district}` : ''}
              </p>
              <p className="text-xs text-gray-500">{l.practice_area ? `${l.practice_area} · ` : ''}{l.contact || ''}</p>
            </div>
            <button
              disabled={busy}
              onClick={() => onToggle(l.id, !l.is_verified)}
              className={`px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 ${
                l.is_verified
                  ? 'border border-red-300 text-red-700 hover:bg-red-50'
                  : 'bg-green-600 text-white hover:bg-green-700'
              }`}
            >
              {l.is_verified ? 'Revoke Verification' : 'Verify'}
            </button>
          </div>
        ))}
      </div>
    )}
  </div>
)

// ---- Audit tab ----

const AuditTab: React.FC<{ logs: AuditLogRow[] }> = ({ logs }) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
    <p className="text-sm text-gray-600 mb-4">Administrative actions, newest first. Case and personal data are not logged.</p>
    {logs.length === 0 ? (
      <p className="text-gray-500 text-center py-6">No audit entries yet.</p>
    ) : (
      <div className="space-y-2">
        {logs.map((log) => (
          <div key={log.id} className="border-b border-gray-100 last:border-b-0 pb-2 last:pb-0 flex items-start gap-3">
            <span className="text-xs text-gray-400 flex-shrink-0 w-36">{new Date(log.created_at).toLocaleString()}</span>
            <span className="text-xs font-medium text-gray-800 flex-shrink-0">{log.action}</span>
            <span className="text-xs text-gray-500">{log.entity_type}{log.entity_id ? ` · ${log.entity_id.slice(0, 8)}` : ''}</span>
            {Object.keys(log.details || {}).length > 0 && (
              <span className="text-xs text-gray-400 truncate">{JSON.stringify(log.details)}</span>
            )}
          </div>
        ))}
      </div>
    )}
  </div>
)

export default AdminPortal
