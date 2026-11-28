import Tesseract from 'tesseract.js'

export interface OcrProgress {
  status: string
  progress: number // 0-1
}

export interface OcrResult {
  text: string
  confidence: number // 0-100
  language: string
  lowQualityPages: number[]
}

// Languages supported by Tesseract.js for Indian FIRs
// eng = English, tam = Tamil, hin = Hindi
const SUPPORTED_LANGS = ['eng', 'tam', 'hin']

// Determine which Tesseract language packs to load based on UI language
export function getOcrLanguages(uiLanguage: string): string {
  switch (uiLanguage) {
    case 'ta':
      return 'eng+tam'
    case 'hi':
      return 'eng+hin'
    default:
      return 'eng'
  }
}

// Classify OCR confidence level
function classifyConfidence(confidence: number): 'high' | 'medium' | 'low' | 'failed' {
  if (confidence >= 80) return 'high'
  if (confidence >= 60) return 'medium'
  if (confidence >= 30) return 'low'
  return 'failed'
}

// Run OCR on an image file or PDF page image
export async function runOcr(
  imageBlob: Blob,
  languages: string,
  onProgress?: (p: OcrProgress) => void
): Promise<OcrResult> {
  const result = await Tesseract.recognize(imageBlob, languages, {
    logger: (m: { status: string; progress: number }) => {
      if (onProgress) {
        onProgress({ status: m.status, progress: m.progress })
      }
    },
  })

  const text = result.data.text || ''
  const confidence = result.data.confidence || 0

  return {
    text,
    confidence,
    language: languages,
    lowQualityPages: confidence < 60 ? [0] : [],
  }
}

export { classifyConfidence, SUPPORTED_LANGS }
