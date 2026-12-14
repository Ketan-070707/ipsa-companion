import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = worker

/** Preserve coordinates for multi-column rows instead of flattening a page. */
export async function readTranscript(file: File, signal: AbortSignal) {
  const bytes = await file.arrayBuffer()
  signal.throwIfAborted()
  const task = getDocument({
    data: bytes,
    stopAtErrors: true,
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
  })
  const cancel = () => {
    void task.destroy()
  }
  signal.addEventListener('abort', cancel, { once: true })
  const lines: string[] = []
  try {
    const pdf = await task.promise
    if (pdf.numPages > 30) throw new Error()
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      let row: { x: number; value: string }[] = []
      let lastY = Infinity
      function flush() {
        const text = row
          .sort((a, b) => a.x - b.x)
          .map((i) => i.value)
          .join(' ')
          .trim()
        if (text) lines.push(text)
        row = []
      }
      const words = content.items.filter((a) => 'str' in a && a.str.trim())
      for (const token of words) {
        if (!('str' in token)) continue
        const y = token.transform[5]
        if (Math.abs(y - lastY) > 2) flush()
        row.push({ x: token.transform[4], value: token.str.trim() })
        lastY = y
      }
      flush()
      page.cleanup()
      if (lines.length > 3000) throw new Error()
    }
    if (!lines.length) throw new Error()
    return lines.join('\n')
  } finally {
    signal.removeEventListener('abort', cancel)
    if (!signal.aborted) await task.destroy()
  }
}
