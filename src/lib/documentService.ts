import { supabase } from './supabaseClient'

// Allowed MIME types for FIR and related documents
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/tiff',
]

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB
const MAX_PAGE_COUNT = 50

export interface FileValidationResult {
  valid: boolean
  error: string | null
  mimeType: string
  fileSize: number
}

export function validateFile(file: File): FileValidationResult {
  const mimeType = file.type || guessMimeFromName(file.name)
  const fileSize = file.size

  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    return {
      valid: false,
      error: `Unsupported file type: ${mimeType || 'unknown'}. Please upload a PDF, JPG, PNG, WebP, or TIFF file.`,
      mimeType,
      fileSize,
    }
  }

  if (fileSize > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File is too large (${(fileSize / 1024 / 1024).toFixed(1)} MB). Maximum allowed is ${MAX_FILE_SIZE / 1024 / 1024} MB.`,
      mimeType,
      fileSize,
    }
  }

  if (fileSize === 0) {
    return {
      valid: false,
      error: 'File appears to be empty.',
      mimeType,
      fileSize,
    }
  }

  return { valid: true, error: null, mimeType, fileSize }
}

function guessMimeFromName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    tiff: 'image/tiff',
    tif: 'image/tiff',
  }
  return map[ext] || ''
}

export interface UploadResult {
  documentId: string
  caseId: string
  filePath: string
}

// Create a case record and upload the document to Supabase Storage
export async function uploadDocument(
  file: File,
  documentType: 'fir' | 'remand_order' | 'charge_sheet' | 'bail_order' | 'other',
  mimeType: string,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) {
    throw new Error('You must be signed in to upload documents.')
  }
  const userId = userData.user.id

  // 1. Create a case record
  const { data: caseRow, error: caseError } = await supabase
    .from('cases')
    .insert({
      status: 'draft',
      title: file.name,
    })
    .select('id')
    .single()

  if (caseError || !caseRow) {
    throw new Error(`Failed to create case: ${caseError?.message || 'Unknown error'}`)
  }
  const caseId = caseRow.id

  // 2. Upload file to storage
  const fileExt = file.name.split('.').pop() || 'bin'
  const fileName = `${userId}/${caseId}/${documentType}-${Date.now()}.${fileExt}`
  const bucket = 'case-documents'

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(fileName, file, {
      contentType: mimeType,
      upsert: false,
      onProgress: (evt) => {
        if (onProgress && evt.total > 0) {
          onProgress(Math.round((evt.loaded / evt.total) * 100))
        }
      },
    })

  if (uploadError) {
    throw new Error(`Upload failed: ${uploadError.message}`)
  }

  // 3. Create document record
  const { data: docRow, error: docError } = await supabase
    .from('documents')
    .insert({
      case_id: caseId,
      document_type: documentType,
      file_name: file.name,
      file_path: fileName,
      file_size: file.size,
      mime_type: mimeType,
      status: 'uploaded',
      storage_bucket: bucket,
    })
    .select('id')
    .single()

  if (docError || !docRow) {
    throw new Error(`Failed to create document record: ${docError?.message || 'Unknown error'}`)
  }

  return {
    documentId: docRow.id,
    caseId,
    filePath: fileName,
  }
}

// Create a time-limited signed URL for viewing the document
export async function getDocumentUrl(filePath: string, bucket: string = 'case-documents'): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(filePath, 300) // 5 minutes

  if (error || !data?.signedUrl) {
    return null
  }
  return data.signedUrl
}

// Update document with OCR results
export async function updateOcrResult(
  documentId: string,
  ocrText: string,
  confidence: 'high' | 'medium' | 'low' | 'failed',
  language: string,
  lowQualityPages: number[]
): Promise<void> {
  const { error } = await supabase
    .from('documents')
    .update({
      ocr_text: ocrText,
      ocr_confidence: confidence,
      ocr_language: language,
      low_quality_pages: lowQualityPages,
      status: confidence === 'failed' ? 'ocr_failed' : 'ocr_complete',
    })
    .eq('id', documentId)

  if (error) {
    throw new Error(`Failed to save OCR result: ${error.message}`)
  }
}

// Mark document as OCR processing
export async function markOcrProcessing(documentId: string): Promise<void> {
  const { error } = await supabase
    .from('documents')
    .update({ status: 'ocr_processing' })
    .eq('id', documentId)

  if (error) {
    throw new Error(`Failed to update document status: ${error.message}`)
  }
}

export { MAX_PAGE_COUNT }
