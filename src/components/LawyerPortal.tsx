import React, { useState, useEffect } from 'react'
import {
  ArrowLeft, Scale, FileText, Phone, MapPin, Award, Inbox, Clock,
  CheckCircle, Eye, Mail, Lock, User, Gavel, AlertCircle,
  Loader2, Shield, MessageSquare,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthScreen from './AuthScreen'
import {
  registerLawyer, getLawyerProfile, getLegalAidRequestsForLawyer,
  getCaseForLawyer, submitLawyerReview, assignLawyerToRequest,
  type LawyerProfile, type LegalAidRequest,
} from '../lib/lawyerService'

interface LawyerPortalProps {
  language: string
  onBack: () => void
}

const LawyerPortal: React.FC<LawyerPortalProps> = ({ language, onBack }) => {
  const { user } = useAuth()
  const [profile, setProfile] = useState<LawyerProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<LegalAidRequest[]>([])
  const [activeTab, setActiveTab] = useState<'register' | 'dashboard'>('dashboard')
  const [selectedRequest, setSelectedRequest] = useState<LegalAidRequest | null>(null)
  const [caseData, setCaseData] = useState<any>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewStatus, setReviewStatus] = useState<'verified' | 'needs_correction' | 'further_review'>('needs_correction')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Registration form state
  const [regForm, setRegForm] = useState({
    name: '', barEnrolmentNumber: '', barCouncil: '',
    state: '', district: '', practiceArea: '', contact: '',
  })

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }
    loadProfile()
  }, [user])

  const loadProfile = async () => {
    setLoading(true)
    setError(null)
    const p = await getLawyerProfile()
    setProfile(p)
    if (p) {
      setActiveTab('dashboard')
      await loadRequests()
    } else {
      setActiveTab('register')
    }
    setLoading(false)
  }

  const loadRequests = async () => {
    const reqs = await getLegalAidRequestsForLawyer()
    setRequests(reqs)
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const p = await registerLawyer(
        regForm.name, regForm.barEnrolmentNumber, regForm.barCouncil,
        regForm.state, regForm.district, regForm.practiceArea, regForm.contact,
      )
      setProfile(p)
      setActiveTab('dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSelectRequest = async (req: LegalAidRequest) => {
    setSelectedRequest(req)
    setCaseData(null)
    setReviewComment('')
    setReviewStatus('needs_correction')
    const data = await getCaseForLawyer(req.case_id)
    setCaseData(data)
  }

  const handleAssignSelf = async (reqId: string) => {
    if (!profile) return
    setSubmitting(true)
    setError(null)
    try {
      await assignLawyerToRequest(reqId, profile.id)
      await loadRequests()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitReview = async () => {
    if (!selectedRequest) return
    setSubmitting(true)
    setError(null)
    try {
      await submitLawyerReview(selectedRequest.case_id, reviewStatus, reviewComment, null)
      setSelectedRequest(null)
      setCaseData(null)
      await loadRequests()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit review')
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return <AuthScreen language={language} onBack={onBack} />
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-red-600 animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <button onClick={onBack} className="flex items-center space-x-2 text-red-600 hover:text-red-700 font-semibold">
            <ArrowLeft className="w-5 h-5" />
            <span>Back to Home</span>
          </button>
          {profile && (
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500">{profile.name}</span>
              {profile.is_verified ? (
                <span className="text-xs px-2 py-0.5 bg-green-100 text-green-800 rounded border border-green-200 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> Verified
                </span>
              ) : (
                <span className="text-xs px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded border border-yellow-200 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Pending verification
                </span>
              )}
            </div>
          )}
        </div>

        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Lawyer Portal</h1>
          <p className="text-xl text-gray-600">Legal aid requests and case review</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-700 font-medium">{error}</p>
          </div>
        )}

        {/* Registration Tab */}
        {activeTab === 'register' && (
          <div className="bg-white rounded-xl shadow-lg p-8 max-w-2xl mx-auto">
            <div className="flex items-center space-x-3 mb-6">
              <User className="w-8 h-8 text-red-600" />
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Lawyer Registration</h2>
                <p className="text-sm text-gray-600">Register with your bar enrolment details. An admin must verify your registration before you can see any case.</p>
              </div>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700">Full Name *</label>
                <input
                  type="text" required value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                  className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-700">Bar Enrolment Number *</label>
                  <input
                    type="text" required value={regForm.barEnrolmentNumber}
                    onChange={(e) => setRegForm({ ...regForm, barEnrolmentNumber: e.target.value })}
                    className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Bar Council *</label>
                  <input
                    type="text" required value={regForm.barCouncil}
                    onChange={(e) => setRegForm({ ...regForm, barCouncil: e.target.value })}
                    placeholder="e.g. Bar Council of Tamil Nadu"
                    className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-700">State *</label>
                  <input
                    type="text" required value={regForm.state}
                    onChange={(e) => setRegForm({ ...regForm, state: e.target.value })}
                    className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">District *</label>
                  <input
                    type="text" required value={regForm.district}
                    onChange={(e) => setRegForm({ ...regForm, district: e.target.value })}
                    className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Practice Area *</label>
                <input
                  type="text" required value={regForm.practiceArea}
                  onChange={(e) => setRegForm({ ...regForm, practiceArea: e.target.value })}
                  placeholder="e.g. Criminal Law, Bail Matters"
                  className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Contact (Phone or Email) *</label>
                <input
                  type="text" required value={regForm.contact}
                  onChange={(e) => setRegForm({ ...regForm, contact: e.target.value })}
                  className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                />
              </div>

              <button
                type="submit" disabled={submitting}
                className="w-full bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {submitting ? 'Registering...' : 'Register as Lawyer'}
              </button>
            </form>

            <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start space-x-3">
              <Shield className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-blue-800">
                Your registration will be reviewed by an administrator. You will not see any case until your registration is verified.
              </p>
            </div>
          </div>
        )}

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && profile && (
          <>
            {/* Not verified warning */}
            {!profile.is_verified && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start space-x-3 mb-6">
                <Clock className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-yellow-800">Registration pending verification</p>
                  <p className="text-sm text-yellow-700 mt-1">
                    An administrator must verify your bar enrolment details before you can access case data.
                    You can see legal aid requests but cannot review cases until verified.
                  </p>
                </div>
              </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                <div className="flex items-center space-x-2">
                  <Inbox className="w-5 h-5 text-blue-600" />
                  <span className="text-sm font-medium text-gray-700">Pending</span>
                </div>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {requests.filter((r) => r.status === 'pending').length}
                </p>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                <div className="flex items-center space-x-2">
                  <Gavel className="w-5 h-5 text-orange-600" />
                  <span className="text-sm font-medium text-gray-700">Assigned</span>
                </div>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {requests.filter((r) => r.status === 'assigned').length}
                </p>
              </div>
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                  <span className="text-sm font-medium text-gray-700">Completed</span>
                </div>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {requests.filter((r) => r.status === 'completed').length}
                </p>
              </div>
            </div>

            {/* Requests List */}
            {selectedRequest ? (
              <CaseReviewPanel
                request={selectedRequest}
                caseData={caseData}
                reviewComment={reviewComment}
                setReviewComment={setReviewComment}
                reviewStatus={reviewStatus}
                setReviewStatus={setReviewStatus}
                onSubmit={handleSubmitReview}
                onBack={() => { setSelectedRequest(null); setCaseData(null) }}
                submitting={submitting}
                isVerified={profile.is_verified}
              />
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Legal Aid Requests</h3>
                {requests.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">
                    No legal aid requests yet. When a citizen requests help, it will appear here.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {requests.map((req) => (
                      <div key={req.id} className="border border-gray-200 rounded-lg p-4 flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-xs px-2 py-0.5 rounded border ${
                              req.status === 'pending' ? 'bg-blue-100 text-blue-800 border-blue-200' :
                              req.status === 'assigned' ? 'bg-orange-100 text-orange-800 border-orange-200' :
                              req.status === 'completed' ? 'bg-green-100 text-green-800 border-green-200' :
                              'bg-gray-100 text-gray-600 border-gray-200'
                            }`}>
                              {req.status}
                            </span>
                            {req.consent_given && (
                              <span className="text-xs text-green-600 flex items-center gap-1">
                                <CheckCircle className="w-3 h-3" /> Consent given
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-gray-700">
                            Case ID: {req.case_id.substring(0, 8)}...
                          </p>
                          {req.message && (
                            <p className="text-xs text-gray-500 mt-1">{req.message}</p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          {req.status === 'pending' && profile.is_verified && (
                            <button
                              onClick={() => handleAssignSelf(req.id)}
                              disabled={submitting}
                              className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
                            >
                              Accept
                            </button>
                          )}
                          {req.status === 'assigned' && profile.is_verified && (
                            <button
                              onClick={() => handleSelectRequest(req)}
                              className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 flex items-center gap-1"
                            >
                              <Eye className="w-4 h-4" /> Review
                            </button>
                          )}
                          {req.status === 'completed' && (
                            <button
                              onClick={() => handleSelectRequest(req)}
                              className="px-4 py-2 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50 flex items-center gap-1"
                            >
                              <Eye className="w-4 h-4" /> View
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ---- Case Review Panel ----

interface CaseReviewPanelProps {
  request: LegalAidRequest
  caseData: any
  reviewComment: string
  setReviewComment: (v: string) => void
  reviewStatus: 'verified' | 'needs_correction' | 'further_review'
  setReviewStatus: (v: 'verified' | 'needs_correction' | 'further_review') => void
  onSubmit: () => void
  onBack: () => void
  submitting: boolean
  isVerified: boolean
}

const CaseReviewPanel: React.FC<CaseReviewPanelProps> = ({
  request, caseData, reviewComment, setReviewComment,
  reviewStatus, setReviewStatus, onSubmit, onBack, submitting, isVerified,
}) => {
  if (!caseData) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
        <Loader2 className="w-8 h-8 text-red-600 mx-auto mb-4 animate-spin" />
        <p className="text-gray-600">Loading case data...</p>
        <button onClick={onBack} className="mt-4 text-red-600 font-medium">Back</button>
      </div>
    )
  }

  const { extraction, mappings, assessments, reviews } = caseData
  const ext = extraction?.confirmed_json || extraction?.extraction_json

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="flex items-center space-x-2 text-red-600 font-medium">
        <ArrowLeft className="w-4 h-4" /> Back to requests
      </button>

      {/* Case Summary */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Case Summary</h3>
        {ext && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><span className="text-xs text-gray-500">FIR Number</span><p className="text-sm text-gray-900">{ext.case?.fir_number?.value || 'N/A'}</p></div>
            <div><span className="text-xs text-gray-500">Police Station</span><p className="text-sm text-gray-900">{ext.case?.police_station?.value || 'N/A'}</p></div>
            <div><span className="text-xs text-gray-500">Sections</span><p className="text-sm text-gray-900">{ext.legal?.sections?.value?.join(', ') || 'N/A'}</p></div>
            <div><span className="text-xs text-gray-500">Incident Date</span><p className="text-sm text-gray-900">{ext.facts?.incident_date?.value || 'N/A'}</p></div>
          </div>
        )}
      </div>

      {/* Section Mappings */}
      {mappings.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Section Mappings</h3>
          <div className="space-y-2">
            {mappings.map((m: any, i: number) => (
              <div key={i} className="border-b border-gray-100 last:border-b-0 pb-2 last:pb-0">
                <p className="font-medium text-gray-900">{m.act} s.{m.section_number} — {m.bailable}</p>
                <p className="text-sm text-gray-600">{m.official_description}</p>
                <p className="text-xs text-gray-500">Punishment: {m.punishment}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assessment Results */}
      {assessments.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Assessment Results</h3>
          <div className="space-y-3">
            {assessments.map((a: any, i: number) => (
              <div key={i} className="border-b border-gray-100 last:border-b-0 pb-3 last:pb-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-gray-900 text-sm">{a.route}</span>
                  <span className={`text-xs px-2 py-0.5 rounded border ${
                    a.outcome === 'potentially_eligible' ? 'bg-green-100 text-green-800 border-green-200' :
                    a.outcome === 'requires_legal_review' ? 'bg-yellow-100 text-yellow-800 border-yellow-200' :
                    a.outcome === 'not_currently_eligible' ? 'bg-red-100 text-red-800 border-red-200' :
                    'bg-blue-100 text-blue-800 border-blue-200'
                  }`}>{a.outcome}</span>
                </div>
                <p className="text-xs text-gray-600">{a.reasoning}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Previous Reviews */}
      {reviews.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Review History</h3>
          <div className="space-y-2">
            {reviews.map((r: any, i: number) => (
              <div key={i} className="border-b border-gray-100 last:border-b-0 pb-2 last:pb-0">
                <span className={`text-xs px-2 py-0.5 rounded border ${
                  r.review_status === 'verified' ? 'bg-green-100 text-green-800 border-green-200' :
                  r.review_status === 'needs_correction' ? 'bg-yellow-100 text-yellow-800 border-yellow-200' :
                  'bg-orange-100 text-orange-800 border-orange-200'
                }`}>{r.review_status}</span>
                {r.comments && <p className="text-sm text-gray-700 mt-1">{r.comments}</p>}
                <p className="text-xs text-gray-400 mt-1">{new Date(r.created_at).toLocaleDateString()}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Review Form */}
      {request.status === 'assigned' && isVerified && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Submit Review</h3>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700">Review Status</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
                {(['verified', 'needs_correction', 'further_review'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setReviewStatus(s)}
                    className={`px-4 py-2 text-sm rounded-lg border font-medium transition-colors ${
                      reviewStatus === s
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {s === 'verified' ? 'Verified' : s === 'needs_correction' ? 'Needs Correction' : 'Further Review'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Comments</label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={4}
                className="w-full mt-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-600"
                placeholder="Add your review comments..."
              />
            </div>
            <button
              onClick={onSubmit}
              disabled={submitting}
              className="w-full bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-3">
            The system's original result is preserved. Your review is added to the history.
          </p>
        </div>
      )}
    </div>
  )
}

export default LawyerPortal
