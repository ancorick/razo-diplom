import { describe, expect, it } from 'vitest'
import { EN, EN_PLURAL } from './en'
import { HY, HY_PLURAL } from './hy'
import { plural, setLang, t, tr } from '.'

// every t('…') key in the source must have an English and an Armenian entry
const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!./*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const keys = [
  ...new Set(
    Object.values(sources).flatMap((src) =>
      [...src.matchAll(/\bt\(\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/g)].map((m) =>
        m[1].startsWith('"') ? (JSON.parse(m[1]) as string) : m[1].slice(1, -1).replace(/\\'/g, "'"),
      ),
    ),
  ),
]

describe('dictionaries', () => {
  it('cover every interface key', () => {
    expect(keys.length).toBeGreaterThan(400)
    expect(keys.filter((k) => !(k in EN))).toEqual([])
    expect(keys.filter((k) => !(k in HY))).toEqual([])
  })
  it('translate every English entry into Armenian too', () => {
    // Armenian also translates the English demo data, so it may have more entries
    expect(Object.keys(EN).filter((k) => !(k in HY))).toEqual([])
    expect(Object.keys(EN_PLURAL).sort()).toEqual(Object.keys(HY_PLURAL).sort())
  })
})

describe('translation', () => {
  it('translates interface text and stored analysis text', () => {
    setLang('en')
    expect(t('Главная')).toBe('Home')
    expect(tr('Найдено около 4 лет опыта, требуется от 3 лет')).toBe('About 4 years of experience found, 3 years+ required')
    expect(tr('Не найдены навыки: Docker, Английский язык')).toBe('Skills not found: Docker, English')
    expect(tr('Напишите сопроводительное письмо')).toBe('Write a cover letter')
    expect(tr('неизвестный текст')).toBe('неизвестный текст')
    expect(plural(1, 'совет', 'совета', 'советов')).toBe('tip')
    expect(plural(5, 'совет', 'совета', 'советов')).toBe('tips')
    setLang('hy')
    expect(t('Главная')).toBe('Գլխավոր')
    expect(plural(5, 'совет', 'совета', 'советов')).toBe('խորհուրդ')
    setLang('ru')
    expect(t('Главная')).toBe('Главная')
    expect(plural(5, 'совет', 'совета', 'советов')).toBe('советов')
  })
})
