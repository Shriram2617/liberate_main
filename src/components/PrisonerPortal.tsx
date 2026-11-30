import React, { useState, useRef } from 'react'
import {
  Upload, FileText, ArrowLeft, AlertCircle, X,
  Loader2, Eye, EyeOff, LogOut, Lock, ArrowRight,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthScreen from './AuthScreen'
import CaseReviewScreen from './CaseReviewScreen'
import SectionMappingScreen from './SectionMappingScreen'
import AssessmentScreen from './AssessmentScreen'
import ReportScreen from './ReportScreen'
import {
  validateFile, uploadDocument, updateOcrResult, markOcrProcessing, getDocumentUrl,
} from '../lib/documentService'
import { processPdf } from '../lib/pdfService'
import { runOcr, getOcrLanguages, classifyConfidence } from '../lib/ocrService'
import { extractCaseData, saveExtraction, confirmExtraction } from '../lib/extractionService'
import { saveSectionMappings } from '../lib/legal/sectionMappingService'
import { saveAssessments, type AssessmentSummary } from '../lib/assessmentService'
import type { CaseExtraction, SectionMapping, AssessmentResult } from '../types/case'

interface PrisonerPortalProps {
  language: string
  onBack: () => void
}

type Step = 'upload' | 'processing' | 'ocr-result' | 'review' | 'section-mapping' | 'assessment' | 'report'

interface UploadedDoc {
  documentId: string
  caseId: string
  filePath: string
  fileName: string
  fileType: string
  fileSize: number
  documentUrl: string | null
}

interface OcrOutput {
  text: string
  confidence: number
  confidenceLevel: 'high' | 'medium' | 'low' | 'failed'
  language: string
  lowQualityPages: number[]
  isScannedPdf: boolean
}

const translations = {
  en: {
    title: 'Prisoner Portal',
    subtitle: 'Upload your FIR document for OCR text extraction and case analysis',
    uploadFir: 'Upload FIR Document',
    uploadDesc: 'Upload your FIR copy (PDF, JPG, PNG, or TIFF). We will extract the text using OCR.',
    dragDrop: 'Drag & drop your FIR document here, or click to select',
    selectFile: 'Select File',
    process: 'Process Document',
    processing: 'Processing...',
    backToHome: 'Back to Home',
    signedInAs: 'Signed in as',
    signOut: 'Sign Out',
    fileTooLarge: 'File is too large. Maximum 10 MB.',
    invalidType: 'Unsupported file type. Please upload PDF, JPG, PNG, WebP, or TIFF.',
    ocrComplete: 'OCR Complete',
    ocrText: 'Extracted Text',
    ocrConfidence: 'OCR Confidence',
    lowQuality: 'Low Quality Pages Detected',
    lowQualityDesc: 'Some pages could not be read clearly. Please re-upload a clearer scan or enter the details manually.',
    viewOriginal: 'View Original Document',
    hideOriginal: 'Hide Original',
    noText: 'No text could be extracted from this document. Please try a clearer scan or enter details manually.',
    ocrProgress: 'Processing document...',
    uploading: 'Uploading...',
    runningOcr: 'Running OCR...',
    extractingText: 'Extracting text from PDF...',
    newUpload: 'Upload Another Document',
    aiDisclaimer: 'The system extracts text from your document using OCR. This text will be reviewed and corrected before any legal analysis. OCR results may contain errors.',
    securityNote: 'Your document is stored privately. Only you can access it.',
    retry: 'Try Again',
    proceedToReview: 'Review Extracted Information',
    reviewDesc: 'Review and correct the extracted case details before proceeding to legal analysis.',
  },
  hi: {
    title: 'कैदी पोर्टल',
    subtitle: 'OCR टेक्स्ट निष्कर्षण और केस विश्लेषण के लिए अपना FIR दस्तावेज अपलोड करें',
    uploadFir: 'FIR दस्तावेज अपलोड करें',
    uploadDesc: 'अपनी FIR कॉपी अपलोड करें (PDF, JPG, PNG, या TIFF)। हम OCR का उपयोग करके टेक्स्ट निकालेंगे।',
    dragDrop: 'अपना FIR दस्तावेज यहां खींचें और छोड़ें, या चयन करने के लिए क्लिक करें',
    selectFile: 'फाइल चुनें',
    process: 'दस्तावेज प्रोसेस करें',
    processing: 'प्रोसेसिंग...',
    backToHome: 'होम पर वापस जाएं',
    signedInAs: 'इस रूप में साइन इन',
    signOut: 'साइन आउट',
    fileTooLarge: 'फाइल बहुत बड़ी है। अधिकतम 10 MB।',
    invalidType: 'असमर्थित फाइल प्रकार। कृपया PDF, JPG, PNG, WebP, या TIFF अपलोड करें।',
    ocrComplete: 'OCR पूर्ण',
    ocrText: 'निकाला गया टेक्स्ट',
    ocrConfidence: 'OCR विश्वास',
    lowQuality: 'कम गुणवत्ता वाले पन्ने पाए गए',
    lowQualityDesc: 'कुछ पन्ने स्पष्ट रूप से पढ़े नहीं जा सके। कृपया एक स्पष्ट स्कैन फिर से अपलोड करें या विवरण मैन्युअल रूप से दर्ज करें।',
    viewOriginal: 'मूल दस्तावेज देखें',
    hideOriginal: 'छिपाएं',
    noText: 'इस दस्तावेज से कोई टेक्स्ट निकाला नहीं जा सका। कृपया एक स्पष्ट स्कैन आजमाएं या विवरण मैन्युअल रूप से दर्ज करें।',
    ocrProgress: 'दस्तावेज प्रोसेस हो रहा है...',
    uploading: 'अपलोड हो रहा है...',
    runningOcr: 'OCR चल रहा है...',
    extractingText: 'PDF से टेक्स्ट निकाला जा रहा है...',
    newUpload: 'एक और दस्तावेज अपलोड करें',
    aiDisclaimer: 'सिस्टम OCR का उपयोग करके आपके दस्तावेज से टेक्स्ट निकालता है। किसी भी कानूनी विश्लेषण से पहले इस टेक्स्ट की समीक्षा और सुधार किया जाएगा। OCR परिणामों में त्रुटियां हो सकती हैं।',
    securityNote: 'आपका दस्तावेज निजी तौर पर संग्रहीत है। केवल आप इसे एक्सेस कर सकते हैं।',
    retry: 'फिर कोशिश करें',
    proceedToReview: 'निकाले गए विवरण की समीक्षा करें',
    reviewDesc: 'कानूनी विश्लेषण से पहले निकाले गए केस विवरण की समीक्षा और सुधार करें।',
  },
  ta: {
    title: 'கைதி போர்ட்டல்',
    subtitle: 'OCR உரை பிரித்தெடுப்பு மற்றும் வழக்கு பகுப்பாய்வுக்காக உங்கள் FIR ஆவணத்தைப் பதிவேற்றவும்',
    uploadFir: 'FIR ஆவணத்தைப் பதிவேற்றுங்கள்',
    uploadDesc: 'உங்கள் FIR நகலைப் பதிவேற்றுங்கள் (PDF, JPG, PNG, அல்லது TIFF)। OCR மூலம் உரையைப் பிரித்தெடுப்போம்.',
    dragDrop: 'உங்கள் FIR ஆவணத்தை இங்கே இழுத்து விடுங்கள், அல்லது தேர்ந்தெடுக்க கிளிக் செய்யுங்கள்',
    selectFile: 'கோப்பைத் தேர்ந்தெடுக்கவும்',
    process: 'ஆவணத்தை செயலாக்கவும்',
    processing: 'செயலாக்கப்படுகிறது...',
    backToHome: 'வீட்டிற்கு திரும்பு',
    signedInAs: 'உள்நுழைந்தது',
    signOut: 'வெளியேறு',
    fileTooLarge: 'கோப்பு மிகப் பெரியது. அதிகபட்சம் 10 MB.',
    invalidType: 'ஆதரிக்காத கோப்பு வகை. PDF, JPG, PNG, WebP, அல்லது TIFF பதிவேற்றவும்.',
    ocrComplete: 'OCR முடிந்தது',
    ocrText: 'பிரித்தெடுக்கப்பட்ட உரை',
    ocrConfidence: 'OCR நம்பகத்தன்மை',
    lowQuality: 'குறைந்த தர பக்கங்கள் கண்டறியப்பட்டன',
    lowQualityDesc: 'சில பக்கங்களை தெளிவாக வாசிக்க முடியவில்லை. தயவுசெய்து தெளிவான ஸ்கேனை மீண்டும் பதிவேற்றவும் அல்லது விவரங்களை கைமுறையாக உள்ளிடவும்.',
    viewOriginal: 'அசல் ஆவணத்தைப் பார்க்கவும்',
    hideOriginal: 'மறை',
    noText: 'இந்த ஆவணத்திலிருந்து உரையை பிரித்தெடுக்க முடியவில்லை. தயவுசெய்து தெளிவான ஸ்கேனை முயற்சிக்கவும்.',
    ocrProgress: 'ஆவணம் செயலாக்கப்படுகிறது...',
    uploading: 'பதிவேற்றப்படுகிறது...',
    runningOcr: 'OCR இயங்குகிறது...',
    extractingText: 'PDF இலிருந்து உரை பிரித்தெடுக்கப்படுகிறது...',
    newUpload: 'மற்றொரு ஆவணத்தைப் பதிவேற்றவும்',
    aiDisclaimer: 'இந்த அமைப்பு OCR மூலம் உங்கள் ஆவணத்திலிருந்து உரையை பிரித்தெடுக்கிறது. எந்த சட்ட பகுப்பாய்வுக்கும் முன் இந்த உரை மதிப்பாய்வு செய்யப்பட்டு திருத்தப்படும். OCR முடிவுகளில் பிழைகள் இருக்கலாம்.',
    securityNote: 'உங்கள் ஆவணம் தனிப்பட்ட முறையில் சேமிக்கப்படுகிறது. நீங்கள் மட்டுமே அணுக முடியும்.',
    retry: 'மீண்டும் முயற்சிக்கவும்',
    proceedToReview: 'பிரித்தெடுக்கப்பட்ட விவரங்களை மதிப்பாய்வு செய்யவும்',
    reviewDesc: 'சட்ட பகுப்பாய்வுக்கு முன் பிரித்தெடுக்கப்பட்ட வழக்கு விவரங்களை மதிப்பாய்விட்டு திருத்தவும்.',
  },
}

const PrisonerPortal: React.FC<PrisonerPortalProps> = ({ language, onBack }) => {
  const { user, signOut } = useAuth()
  const [step, setStep] = useState<Step>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [processingStatus, setProcessingStatus] = useState('')
  const [processingProgress, setProcessingProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [uploadedDoc, setUploadedDoc] = useState<UploadedDoc | null>(null)
  const [ocrOutput, setOcrOutput] = useState<OcrOutput | null>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  const [showOcrText, setShowOcrText] = useState(true)
  const [caseExtraction, setCaseExtraction] = useState<CaseExtraction | null>(null)
  const [extractionId, setExtractionId] = useState<string | null>(null)
  const [sectionMappings, setSectionMappings] = useState<SectionMapping[]>([])
  const [assessmentResults, setAssessmentResults] = useState<AssessmentResult[]>([])
  const [assessmentSummary, setAssessmentSummary] = useState<AssessmentSummary | null>(null)
  const [sectionFramework, setSectionFramework] = useState<string>('')
  const [sectionFrameworkNotes, setSectionFrameworkNotes] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const t = translations[language as keyof typeof translations] || translations.en

  // If not signed in, show auth screen
  if (!user) {
    return <AuthScreen language={language} onBack={onBack} />
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (!selectedFile) return

    const validation = validateFile(selectedFile)
    if (!validation.valid) {
      setValidationError(validation.error)
      setFile(null)
      return
    }

    setValidationError(null)
    setFile(selectedFile)
    setOcrOutput(null)
    setUploadedDoc(null)
    setError(null)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const droppedFile = e.dataTransfer.files?.[0]
    if (!droppedFile) return

    const validation = validateFile(droppedFile)
    if (!validation.valid) {
      setValidationError(validation.error)
      setFile(null)
      return
    }

    setValidationError(null)
    setFile(droppedFile)
    setOcrOutput(null)
    setUploadedDoc(null)
    setError(null)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const reset = () => {
    setStep('upload')
    setFile(null)
    setValidationError(null)
    setError(null)
    setUploadedDoc(null)
    setOcrOutput(null)
    setProcessingProgress(0)
    setProcessingStatus('')
    setShowOriginal(false)
    setCaseExtraction(null)
    setExtractionId(null)
    setSectionMappings([])
    setAssessmentResults([])
    setAssessmentSummary(null)
    setSectionFramework('')
    setSectionFrameworkNotes([])
  }

  const processDocument = async () => {
    if (!file) return

    setStep('processing')
    setError(null)
    setProcessingStatus(t.uploading)
    setProcessingProgress(0)

    try {
      const validation = validateFile(file)
      if (!validation.valid) {
        setError(validation.error)
        setStep('upload')
        return
      }

      // 1. Upload to Supabase Storage
      const uploadResult = await uploadDocument(
        file,
        'fir',
        validation.mimeType,
      )
      setProcessingProgress(50) // upload done, OCR starting

      // Get signed URL for viewing
      const docUrl = await getDocumentUrl(uploadResult.filePath)

      setUploadedDoc({
        documentId: uploadResult.documentId,
        caseId: uploadResult.caseId,
        filePath: uploadResult.filePath,
        fileName: file.name,
        fileType: validation.mimeType,
        fileSize: file.size,
        documentUrl: docUrl,
      })

      // 2. Mark as OCR processing
      await markOcrProcessing(uploadResult.documentId)

      // 3. Run OCR / text extraction
      const ocrLangs = getOcrLanguages(language)
      const isPdf = validation.mimeType === 'application/pdf'
      const isImage = validation.mimeType.startsWith('image/')

      let ocrText = ''
      let confidence = 0
      let lowQualityPages: number[] = []
      let isScannedPdf = false

      if (isPdf) {
        setProcessingStatus(t.extractingText)
        setProcessingProgress(0)

        const pdfResult = await processPdf(file, ocrLangs, (p) => {
          setProcessingStatus(`${t.extractingText} ${Math.round(p.progress * 100)}%`)
          setProcessingProgress(p.progress * 100)
        })

        ocrText = pdfResult.text
        confidence = pdfResult.confidence
        lowQualityPages = pdfResult.lowQualityPages
        isScannedPdf = pdfResult.isScanned
      } else if (isImage) {
        setProcessingStatus(t.runningOcr)
        setProcessingProgress(0)

        const result = await runOcr(file, ocrLangs, (p) => {
          setProcessingStatus(`${t.runningOcr} ${p.status} ${Math.round(p.progress * 100)}%`)
          setProcessingProgress(p.progress * 100)
        })

        ocrText = result.text
        confidence = result.confidence
        lowQualityPages = result.lowQualityPages
      }

      const confidenceLevel = classifyConfidence(confidence)

      // 4. Save OCR result to database
      await updateOcrResult(
        uploadResult.documentId,
        ocrText,
        confidenceLevel,
        ocrLangs,
        lowQualityPages
      )

      setOcrOutput({
        text: ocrText,
        confidence,
        confidenceLevel,
        language: ocrLangs,
        lowQualityPages,
        isScannedPdf,
      })

      // 5. Run case extraction on the OCR text
      const extracted = extractCaseData(ocrText)
      setCaseExtraction(extracted)

      // 6. Save extraction to database
      if (uploadResult.documentId && uploadResult.caseId) {
        try {
          const extId = await saveExtraction(uploadResult.caseId, uploadResult.documentId, extracted)
          setExtractionId(extId)
        } catch (extErr) {
          // Extraction save failed but OCR succeeded — user can still review
          console.error('Extraction save failed:', extErr)
        }
      }

      setStep('ocr-result')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred during processing.')
      setStep('upload')
    }
  }

  const handleSignOut = async () => {
    await signOut()
    onBack()
  }

  const confidenceColor = (level: string) => {
    switch (level) {
      case 'high': return 'text-green-600 bg-green-50 border-green-200'
      case 'medium': return 'text-yellow-600 bg-yellow-50 border-yellow-200'
      case 'low': return 'text-orange-600 bg-orange-50 border-orange-200'
      case 'failed': return 'text-red-600 bg-red-50 border-red-200'
      default: return 'text-gray-600 bg-gray-50 border-gray-200'
    }
  }

  // ---- Upload Step ----
  const renderUploadStep = () => (
    <div className="bg-white rounded-xl shadow-lg p-8">
      <h2 className="text-2xl font-bold text-gray-900 mb-2">{t.uploadFir}</h2>
      <p className="text-gray-600 mb-6">{t.uploadDesc}</p>

      {validationError && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-700 font-medium">{validationError}</p>
        </div>
      )}

      <div
        className="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center hover:border-red-400 transition-colors cursor-pointer"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onClick={() => fileInputRef.current?.click()}
      >
        <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-600 mb-4">{t.dragDrop}</p>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          accept=".pdf,.jpg,.jpeg,.png,.webp,.tiff,.tif"
          className="hidden"
          id="fir-upload"
        />
        <span className="inline-block bg-red-600 text-white px-6 py-2 rounded-lg cursor-pointer hover:bg-red-700 transition-colors">
          {t.selectFile}
        </span>
      </div>

      {file && (
        <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <FileText className="w-6 h-6 text-green-600" />
              <div>
                <p className="font-semibold text-green-800">{file.name}</p>
                <p className="text-sm text-green-600">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); setFile(null); }}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <div className="mt-8 text-center">
        <button
          onClick={processDocument}
          disabled={!file}
          className="bg-red-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {t.process}
        </button>
      </div>

      <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-start space-x-3">
        <Lock className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-blue-800">{t.securityNote}</p>
      </div>
    </div>
  )

  // ---- Processing Step ----
  const renderProcessingStep = () => (
    <div className="bg-white rounded-xl shadow-lg p-12 text-center">
      <Loader2 className="w-16 h-16 text-red-600 mx-auto mb-6 animate-spin" />
      <h2 className="text-2xl font-bold text-gray-900 mb-4">{t.processing}</h2>
      <p className="text-gray-600 mb-6">{processingStatus}</p>
      <div className="w-full max-w-md mx-auto bg-gray-200 rounded-full h-3 overflow-hidden">
        <div
          className="bg-red-600 h-3 rounded-full transition-all duration-300"
          style={{ width: `${Math.min(processingProgress, 100)}%` }}
        />
      </div>
      <p className="text-sm text-gray-500 mt-2">{Math.round(processingProgress)}%</p>
    </div>
  )

  // ---- OCR Result Step ----
  const renderOcrResultStep = () => (
    <div className="space-y-6">
      {/* OCR Summary */}
      <div className="bg-white rounded-xl shadow-lg p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-900">{t.ocrComplete}</h2>
          <button
            onClick={reset}
            className="text-red-600 hover:text-red-700 font-medium text-sm"
          >
            {t.newUpload}
          </button>
        </div>

        {/* Confidence Badge */}
        <div className="mb-6">
          <div className={`inline-flex items-center space-x-2 px-4 py-2 rounded-lg border ${confidenceColor(ocrOutput?.confidenceLevel || 'failed')}`}>
            <span className="font-semibold text-sm">{t.ocrConfidence}:</span>
            <span className="font-bold">{ocrOutput?.confidence.toFixed(0)}%</span>
            <span className="text-xs uppercase">({ocrOutput?.confidenceLevel})</span>
          </div>
        </div>

        {/* Low Quality Warning */}
        {ocrOutput && ocrOutput.lowQualityPages.length > 0 && (
          <div className="mb-6 p-4 bg-orange-50 border border-orange-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-orange-800">{t.lowQuality}</p>
              <p className="text-sm text-orange-700 mt-1">{t.lowQualityDesc}</p>
              <p className="text-xs text-orange-600 mt-1">
                Pages: {ocrOutput.lowQualityPages.map(p => p + 1).join(', ')}
              </p>
            </div>
          </div>
        )}

        {/* No text extracted */}
        {ocrOutput && ocrOutput.text.trim().length === 0 && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-red-800">{t.noText}</p>
              <button
                onClick={reset}
                className="mt-2 text-red-600 hover:text-red-700 font-medium text-sm"
              >
                {t.retry}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Three separate panels: Original, OCR Text, Extracted Info (placeholder for Phase 3) */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Original Document */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
              <FileText className="w-5 h-5 text-blue-600" />
              <span>Original Document</span>
            </h3>
            <button
              onClick={() => setShowOriginal(!showOriginal)}
              className="text-sm text-red-600 hover:text-red-700 font-medium flex items-center space-x-1"
            >
              {showOriginal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>{showOriginal ? t.hideOriginal : t.viewOriginal}</span>
            </button>
          </div>

          {showOriginal && uploadedDoc?.documentUrl ? (
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              {uploadedDoc.fileType === 'application/pdf' ? (
                <iframe
                  src={uploadedDoc.documentUrl}
                  className="w-full h-[500px]"
                  title="Original Document"
                />
              ) : (
                <img
                  src={uploadedDoc.documentUrl}
                  alt="Original Document"
                  className="w-full max-h-[500px] object-contain"
                />
              )}
            </div>
          ) : (
            <div className="bg-gray-50 p-8 text-center rounded-lg border border-gray-200">
              <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-500">{uploadedDoc?.fileName}</p>
              <p className="text-xs text-gray-400 mt-1">{(uploadedDoc?.fileSize! / 1024 / 1024).toFixed(2)} MB</p>
            </div>
          )}
        </div>

        {/* OCR Text */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
              <FileText className="w-5 h-5 text-green-600" />
              <span>{t.ocrText}</span>
            </h3>
            <button
              onClick={() => setShowOcrText(!showOcrText)}
              className="text-sm text-red-600 hover:text-red-700 font-medium flex items-center space-x-1"
            >
              {showOcrText ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>{showOcrText ? t.hideOriginal : t.viewOriginal}</span>
            </button>
          </div>

          {showOcrText && ocrOutput && ocrOutput.text.trim().length > 0 ? (
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 max-h-[500px] overflow-y-auto">
              <pre className="text-sm text-gray-800 whitespace-pre-wrap font-mono leading-relaxed">
                {ocrOutput.text}
              </pre>
            </div>
          ) : (
            <div className="bg-gray-50 p-8 text-center rounded-lg border border-gray-200">
              <p className="text-sm text-gray-500">
                {ocrOutput?.text.trim().length ? 'Click to view extracted text' : t.noText}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg flex items-start space-x-3">
        <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-yellow-800">{t.aiDisclaimer}</p>
      </div>

      {/* Proceed to Review */}
      {ocrOutput && ocrOutput.text.trim().length > 0 && caseExtraction && (
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">{t.proceedToReview}</h3>
              <p className="text-sm text-gray-600 mt-1">{t.reviewDesc}</p>
            </div>
            <button
              onClick={() => setStep('review')}
              className="bg-red-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-red-700 transition-colors flex items-center space-x-2"
            >
              <span>{t.proceedToReview}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )

  // ---- Review Step ----
  const renderReviewStep = () => {
    if (!caseExtraction || !ocrOutput) {
      return (
        <div className="bg-white rounded-xl shadow-lg p-8 text-center">
          <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
          <p className="text-gray-700">No extraction data available. Please go back and process a document first.</p>
          <button onClick={() => setStep('ocr-result')} className="mt-4 text-red-600 font-medium">Back to OCR</button>
        </div>
      )
    }

    const handleConfirm = async (confirmed: CaseExtraction) => {
      if (!extractionId || !uploadedDoc) {
        throw new Error('Missing extraction or case data. Please go back and reprocess the document.')
      }
      await confirmExtraction(extractionId, confirmed, uploadedDoc.caseId)
      setCaseExtraction(confirmed)
      setStep('section-mapping')
    }

    return (
      <CaseReviewScreen
        extraction={caseExtraction}
        ocrText={ocrOutput.text}
        onConfirm={handleConfirm}
        onBack={() => setStep('ocr-result')}
      />
    )
  }

  // ---- Section Mapping Step ----
  const renderSectionMappingStep = () => {
    if (!caseExtraction || !ocrOutput || !uploadedDoc) {
      return (
        <div className="bg-white rounded-xl shadow-lg p-8 text-center">
          <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
          <p className="text-gray-700">No extraction data available. Please go back and process a document first.</p>
          <button onClick={() => setStep('review')} className="mt-4 text-red-600 font-medium">Back to Review</button>
        </div>
      )
    }

    const handleProceed = async (mappings: SectionMapping[], framework: string) => {
      if (!uploadedDoc) return
      await saveSectionMappings(uploadedDoc.caseId, mappings)
      setSectionMappings(mappings)
      setSectionFramework(framework)
      setStep('assessment')
    }

    return (
      <SectionMappingScreen
        extraction={caseExtraction}
        ocrText={ocrOutput.text}
        caseId={uploadedDoc.caseId}
        onProceed={handleProceed}
        onBack={() => setStep('review')}
      />
    )
  }

  // ---- Assessment Step ----
  const renderAssessmentStep = () => {
    if (!caseExtraction || !uploadedDoc || sectionMappings.length === 0) {
      return (
        <div className="bg-white rounded-xl shadow-lg p-8 text-center">
          <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
          <p className="text-gray-700">No section mapping data available. Please go back and complete section mapping first.</p>
          <button onClick={() => setStep('section-mapping')} className="mt-4 text-red-600 font-medium">Back to Section Mapping</button>
        </div>
      )
    }

    const handleProceed = async (results: AssessmentResult[], summary: AssessmentSummary) => {
      if (!uploadedDoc) return
      await saveAssessments(uploadedDoc.caseId, results, summary.inputs)
      setAssessmentResults(results)
      setAssessmentSummary(summary)
      setStep('report')
    }

    return (
      <AssessmentScreen
        extraction={caseExtraction}
        mappings={sectionMappings}
        caseId={uploadedDoc.caseId}
        onProceed={handleProceed}
        onBack={() => setStep('section-mapping')}
      />
    )
  }

  const renderReportStep = () => {
    if (!caseExtraction || !uploadedDoc) {
      return (
        <div className="bg-white rounded-xl shadow-lg p-8 text-center">
          <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
          <p className="text-gray-700">No case data available. Please complete the previous steps first.</p>
          <button onClick={reset} className="mt-4 text-red-600 font-medium">Start Over</button>
        </div>
      )
    }

    return (
      <ReportScreen
        extraction={caseExtraction}
        mappings={sectionMappings}
        assessments={assessmentResults}
        framework={sectionFramework}
        frameworkNotes={sectionFrameworkNotes}
        summary={assessmentSummary}
        caseId={uploadedDoc.caseId}
        onBack={() => setStep('assessment')}
        onRestart={reset}
      />
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4">
        {/* Header with auth info */}
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={onBack}
            className="flex items-center space-x-2 text-red-600 hover:text-red-700 font-semibold"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t.backToHome}</span>
          </button>

          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-500">
              {t.signedInAs}: <span className="font-medium text-gray-700">{user.email}</span>
            </span>
            <button
              onClick={handleSignOut}
              className="text-sm text-red-600 hover:text-red-700 font-medium flex items-center space-x-1"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </div>

        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">{t.title}</h1>
          <p className="text-xl text-gray-600">{t.subtitle}</p>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-red-700 font-medium">{error}</p>
              <button
                onClick={reset}
                className="mt-2 text-red-600 hover:text-red-700 font-medium text-sm"
              >
                {t.retry}
              </button>
            </div>
          </div>
        )}

        {/* Main Content */}
        {step === 'upload' && renderUploadStep()}
        {step === 'processing' && renderProcessingStep()}
        {step === 'ocr-result' && renderOcrResultStep()}
        {step === 'review' && renderReviewStep()}
        {step === 'section-mapping' && renderSectionMappingStep()}
        {step === 'assessment' && renderAssessmentStep()}
        {step === 'report' && renderReportStep()}
      </div>
    </div>
  )
}

export default PrisonerPortal
