// PDF text extraction and rendering using pdf.js
// For text-based PDFs: extract text directly (fast, accurate)
// For scanned PDFs: render pages to canvas, then OCR each page

import type { OcrProgress, OcrResult } from './ocrService'
import { runOcr } from './ocrService'

// Dynamically import pdf.js to avoid bundling issues
let pdfjsLib: any = null

async function getPdfLib() {
  if (!pdfjsLib) {
    pdfjsLib = await import('pdfjs-dist')
    // Use the worker from the same package version
    const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl.href
  }
  return pdfjsLib
}

export interface PdfProcessResult {
  text: string
  confidence: number
  isScanned: boolean
  lowQualityPages: number[]
  pageTexts: string[]
}

// Check if a PDF page has extractable text or is a scanned image
function isPageScanned(textContent: string): boolean {
  const trimmed = textContent.trim()
  // If very little text is extracted, the page is likely scanned
  return trimmed.length < 10
}

// Extract text from a text-based PDF (no OCR needed)
export async function extractTextFromPdf(
  file: File,
  onProgress?: (p: OcrProgress) => void
): Promise<PdfProcessResult> {
  const pdfjs = await getPdfLib()
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise
  const numPages = pdf.numPages
  const pageTexts: string[] = []
  const lowQualityPages: number[] = []

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i)
    const textContent = await page.getTextContent()
    const pageText = textContent.items
      .map((item: any) => item.str || '')
      .join(' ')

    pageTexts.push(pageText)

    if (isPageScanned(pageText)) {
      lowQualityPages.push(i - 1) // 0-indexed
    }

    if (onProgress) {
      onProgress({ status: `extracting page ${i}/${numPages}`, progress: i / numPages })
    }
  }

  const fullText = pageTexts.join('\n\n--- Page Break ---\n\n')
  const scannedPageCount = lowQualityPages.length
  const isScanned = scannedPageCount > numPages / 2

  // If most pages are scanned, confidence is lower
  const confidence = isScanned ? 40 : 90

  return {
    text: fullText,
    confidence,
    isScanned,
    lowQualityPages,
    pageTexts,
  }
}

// Render a PDF page to a canvas blob for OCR
async function renderPageToBlob(pdf: any, pageNum: number): Promise<Blob> {
  const page = await pdf.getPage(pageNum)
  const viewport = page.getViewport({ scale: 2.0 })
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  if (!context) throw new Error('Canvas context not available')

  canvas.width = viewport.width
  canvas.height = viewport.height

  await page.render({ canvasContext: context, viewport }).promise

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Failed to render page to blob'))
    }, 'image/png')
  })
}

// OCR a scanned PDF by rendering each page to an image
export async function ocrScannedPdf(
  file: File,
  languages: string,
  onProgress?: (p: OcrProgress) => void
): Promise<PdfProcessResult> {
  const pdfjs = await getPdfLib()
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise
  const numPages = pdf.numPages
  const pageTexts: string[] = []
  const lowQualityPages: number[] = []
  let totalConfidence = 0

  for (let i = 1; i <= numPages; i++) {
    const blob = await renderPageToBlob(pdf, i)
    const result: OcrResult = await runOcr(blob, languages, (p) => {
      if (onProgress) {
        onProgress({
          status: `OCR page ${i}/${numPages}: ${p.status}`,
          progress: ((i - 1) + p.progress) / numPages,
        })
      }
    })

    pageTexts.push(result.text)

    if (result.confidence < 60) {
      lowQualityPages.push(i - 1)
    }

    totalConfidence += result.confidence
  }

  const avgConfidence = totalConfidence / numPages
  const fullText = pageTexts.join('\n\n--- Page Break ---\n\n')

  return {
    text: fullText,
    confidence: avgConfidence,
    isScanned: true,
    lowQualityPages,
    pageTexts,
  }
}

// Main entry point: process a PDF file
// First tries text extraction. If the PDF is mostly scanned, runs OCR.
export async function processPdf(
  file: File,
  languages: string,
  onProgress?: (p: OcrProgress) => void
): Promise<PdfProcessResult> {
  // First pass: try text extraction
  const textResult = await extractTextFromPdf(file, onProgress)

  // If the PDF has good extractable text, use it
  if (!textResult.isScanned && textResult.text.trim().length > 50) {
    return textResult
  }

  // Otherwise, OCR the scanned pages
  if (onProgress) {
    onProgress({ status: 'PDF appears scanned — running OCR', progress: 0 })
  }

  return ocrScannedPdf(file, languages, onProgress)
}
