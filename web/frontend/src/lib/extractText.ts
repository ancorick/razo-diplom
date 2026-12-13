/**
 * Extracts plain text from an uploaded CV in the browser.
 * PDF and DOCX parsers are loaded on demand so they never weigh on first paint.
 */
import { t } from '../i18n'
export const MAX_FILE_MB = 5
export const ACCEPT = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain'

export class ExtractError extends Error {}

/** Same cap as the analyzer: longer text is cut and the user is told. */
export const MAX_TEXT_CHARS = 60_000

function extensionOf(name: string) {
  return name.toLowerCase().split('.').pop() ?? ''
}

async function fromPdf(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages: string[] = []
  try {
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let line = ''
    const lines: string[] = []
    for (const item of content.items) {
      if (!('str' in item)) continue
      line += item.str
      if (item.hasEOL) {
        lines.push(line)
        line = ''
      } else if (!item.str.endsWith(' ')) {
        line += ' '
      }
    }
    if (line.trim()) lines.push(line)
    pages.push(lines.join('\n'))
  }
  } finally {
    void task.destroy()
  }
  return pages.join('\n\n')
}

async function fromDocx(file: File): Promise<string> {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return result.value
}

export async function extractText(file: File): Promise<string> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    throw new ExtractError(t("Файл больше {0} МБ. Сожмите его или сохраните без изображений.", { 0: MAX_FILE_MB }))
  }
  const ext = extensionOf(file.name)
  let text: string
  try {
    if (ext === 'pdf') text = await fromPdf(file)
    else if (ext === 'docx') text = await fromDocx(file)
    else if (ext === 'txt') text = await file.text()
    else throw new ExtractError(t("Поддерживаются файлы PDF, DOCX и TXT."))
  } catch (err) {
    if (err instanceof ExtractError) throw err
    throw new ExtractError(t("Не удалось прочитать файл. Проверьте, что он не повреждён, или вставьте текст резюме вручную."))
  }
  const clean = text.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').trim()
  if (clean.length < 30) {
    throw new ExtractError(t("В файле не найден текст — похоже, это скан или картинка. Вставьте текст резюме вручную."))
  }
  return clean.slice(0, MAX_TEXT_CHARS)
}
