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

const SUPPORTED_LANGS = ['eng', 'tam', 'hin']
const OCR_TARGET_WIDTH = 2000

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

function classifyConfidence(confidence: number): 'high' | 'medium' | 'low' | 'failed' {
  if (confidence >= 80) return 'high'
  if (confidence >= 60) return 'medium'
  if (confidence >= 30) return 'low'
  return 'failed'
}

async function prepareImage(imageBlob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(imageBlob)
  const scale = Math.min(3, Math.max(1, OCR_TARGET_WIDTH / bitmap.width))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)

  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    bitmap.close()
    throw new Error('Canvas context not available for OCR preprocessing')
  }

  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const contrast = 1.35

  for (let index = 0; index < image.data.length; index += 4) {
    const luminance = image.data[index] * 0.299 + image.data[index + 1] * 0.587 + image.data[index + 2] * 0.114
    const enhanced = Math.max(0, Math.min(255, (luminance - 128) * contrast + 128))
    image.data[index] = enhanced
    image.data[index + 1] = enhanced
    image.data[index + 2] = enhanced
  }

  context.putImageData(image, 0, 0)
  return canvas
}

export async function runOcr(
  imageBlob: Blob,
  languages: string,
  onProgress?: (p: OcrProgress) => void
): Promise<OcrResult> {
  const preprocessedImage = await prepareImage(imageBlob)
  const worker = await Tesseract.createWorker(languages, Tesseract.OEM.LSTM_ONLY, {
    logger: (message: Tesseract.LoggerMessage) => {
      onProgress?.({
        status: message.status,
        progress: Math.max(0, Math.min(1, message.progress)),
      })
    },
  })

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: Tesseract.PSM.AUTO,
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    })

    const result = await worker.recognize(preprocessedImage)
    const text = result.data.text || ''
    const confidence = result.data.confidence || 0

    return {
      text,
      confidence,
      language: languages,
      lowQualityPages: confidence < 60 ? [0] : [],
    }
  } finally {
    await worker.terminate()
  }
}

export { classifyConfidence, SUPPORTED_LANGS }
