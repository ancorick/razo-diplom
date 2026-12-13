import { AlertCircle, FileText, Loader2, Trash2, Upload } from 'lucide-react'
import { useId, useRef, useState, type DragEvent } from 'react'
import { plural } from '../../lib/analyzer'
import { ACCEPT, extractText, ExtractError, MAX_FILE_MB, MAX_TEXT_CHARS } from '../../lib/extractText'
import { Button } from '../ui'
import { t } from '../../i18n'

export interface ResumeValue {
  fileName: string | null
  fileSize: number | null
  text: string
}

interface Props {
  value: ResumeValue
  onChange: (v: ResumeValue) => void
  error?: string
  /** Called before the file picker opens or a file is dropped; return true to block (e.g. not signed in). */
  requireAuth?: () => boolean
}

function formatSize(bytes: number) {
  return bytes > 1024 * 1024 ? t("{0} МБ", { 0: (bytes / 1024 / 1024).toFixed(1).replace('.', ',') }) : t("{0} КБ", { 0: Math.max(1, Math.round(bytes / 1024)) })
}

export function ResumeInput({ value, onChange, error, requireAuth }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const textId = useId()
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [mode, setMode] = useState<'file' | 'paste'>(value.fileName || !value.text ? 'file' : 'paste')
  const [showText, setShowText] = useState(false)

  async function handleFile(file: File | undefined) {
    if (!file || busy) return
    setFileError(null)
    setBusy(true)
    try {
      const text = await extractText(file)
      onChange({ fileName: file.name, fileSize: file.size, text })
    } catch (err) {
      setFileError(err instanceof ExtractError ? err.message : t("Не удалось прочитать файл."))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function openPicker() {
    if (requireAuth?.()) return
    inputRef.current?.click()
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    if (requireAuth?.()) return
    if (!busy) void handleFile(e.dataTransfer.files?.[0])
  }

  const words = value.text.trim() ? value.text.trim().split(/\s+/).length : 0
  const shownError = fileError ?? error
  const errorId = `${textId}-error`

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink" id={`${textId}-title`}>
            {t("Резюме")}
          </h2>
          <p className="mt-1 text-sm text-ink-2">{t("PDF, DOCX или TXT до")} {MAX_FILE_MB} {t("МБ. Файл не покидает ваш браузер.")}</p>
        </div>
        <div className="flex rounded-full bg-panel p-1 text-sm" role="group" aria-label={t("Способ добавления резюме")}>
          {(['file', 'paste'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`h-9 rounded-full px-3.5 font-medium transition-colors duration-150 ${
                mode === m ? 'bg-primary text-on-primary' : 'text-ink-2 hover:bg-primary-soft hover:text-primary-ink'
              }`}
            >
              {m === 'file' ? t("Файл") : t("Вставить текст")}
            </button>
          ))}
        </div>
      </div>

      {shownError && (
        <p id={errorId} role="alert" className="mt-3 flex items-start gap-2 text-sm font-medium text-bad">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {shownError}
        </p>
      )}

      {mode === 'file' ? (
        <div className="mt-4">
          {!value.fileName && value.text.trim() ? (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-canvas px-4 py-3">
              <span className="tile-lilac flex size-10 shrink-0 items-center justify-center rounded-full text-ink">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{t("Текст вставлен вручную")}</p>
                <p className="tabular text-sm text-ink-2">
                  {words} {plural(words, 'слово', 'слова', 'слов')}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setMode('paste')}>
                {t("Изменить")}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openPicker()} loading={busy}>
                {t("Загрузить файл")}
              </Button>
            </div>
          ) : value.fileName ? (
            <div className="rounded-md border border-line bg-canvas">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="tile-lilac flex size-10 shrink-0 items-center justify-center rounded-full text-ink">
                  <FileText className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-all font-medium text-ink">
                    {value.fileName}
                  </p>
                  <p className="tabular text-sm text-ink-2">
                    {value.fileSize ? `${formatSize(value.fileSize)} · ` : ''}{t("извлечено")} {words} {plural(words, 'слово', 'слова', 'слов')}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => openPicker()} loading={busy}>
                  {t("Заменить")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 text-ink-2 hover:bg-bad-soft hover:text-bad"
                  aria-label={t("Удалить файл {0}", { 0: value.fileName })}
                  onClick={() => onChange({ fileName: null, fileSize: null, text: '' })}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <div className="border-t border-line px-4 py-2.5">
                <button
                  type="button"
                  className="text-sm font-medium text-primary hover:underline"
                  aria-expanded={showText}
                  aria-controls={textId}
                  onClick={() => setShowText((s) => !s)}
                >
                  {showText ? t("Скрыть извлечённый текст") : t("Проверить извлечённый текст")}
                </button>
                {showText && (
                  <textarea
                    id={textId}
                    aria-label={t("Извлечённый текст резюме")}
                    className="field mt-2 min-h-56 font-sans text-sm"
                    value={value.text}
                    onChange={(e) => onChange({ ...value, text: e.target.value })}
                  />
                )}
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex flex-col items-center gap-3 rounded-md border-2 border-dashed px-6 py-10 text-center transition-colors duration-150 ${
                dragging ? 'border-primary bg-primary-soft' : shownError ? 'border-bad/50 bg-canvas' : 'border-line-strong bg-canvas'
              }`}
            >
              {busy ? (
                <>
                  <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
                  <p className="font-medium text-ink" role="status">
                    {t("Извлекаем текст из файла…")}
                  </p>
                </>
              ) : (
                <>
                  <Button variant="primary" onClick={() => openPicker()} aria-describedby={shownError ? errorId : undefined}>
                    <Upload className="size-4" aria-hidden="true" />
                    {t("Загрузить резюме")}
                  </Button>
                  <p className="text-sm text-ink-2">{t("или перетащите файл сюда")}</p>
                </>
              )}
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </div>
      ) : (
        <div className="mt-4">
          <label htmlFor={`${textId}-paste`} className="mb-1.5 block text-sm font-medium text-ink">
            {t("Текст резюме")}
          </label>
          <textarea
            id={`${textId}-paste`}
            className="field min-h-64 text-sm"
            placeholder={t("Фамилия Имя\nДолжность\nemail · телефон\n\nНавыки\n…\n\nОпыт работы\n03.2022 — н.в.  Компания, должность\n…")}
            value={value.text}
            aria-invalid={shownError ? true : undefined}
            aria-describedby={shownError ? errorId : undefined}
            maxLength={MAX_TEXT_CHARS}
            onChange={(e) => onChange({ fileName: null, fileSize: null, text: e.target.value })}
          />
          <p className="tabular mt-1.5 text-sm text-ink-2">{words} {plural(words, 'слово', 'слова', 'слов')}</p>
        </div>
      )}
    </div>
  )
}
