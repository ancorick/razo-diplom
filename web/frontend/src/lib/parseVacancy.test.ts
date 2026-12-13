import { describe, expect, it } from 'vitest'
import { DEMO_VACANCIES, sk as skFromData } from '../data/vacancies'
import { CATEGORIES } from '../types'
import { hasSkill, normalize } from './analyzer'
import { findSkills, inferCategory, sk, SKILL_DICT, toSkill } from './skills'

const names = (text: string) => findSkills(text).map((s) => s.name)

/** Aliases that are only recognised in a technical context, see CONTEXT_RULES in skills.ts. */
const CONTEXT_ONLY = new Set(['go', 'rest', 'express', 'compose', 'c/c++', 'язык c', 'ansi c'])

describe('skill dictionary', () => {
  it('has 150–320 entries with unique names', () => {
    expect(SKILL_DICT.length).toBeGreaterThanOrEqual(150)
    expect(SKILL_DICT.length).toBeLessThanOrEqual(320)
    const unique = new Set(SKILL_DICT.map((e) => e.name.toLowerCase()))
    expect(unique.size).toBe(SKILL_DICT.length)
  })

  it('keeps aliases lower-case and owned by exactly one entry', () => {
    const owner = new Map<string, string>()
    for (const entry of SKILL_DICT) {
      expect(entry.aliases.length, entry.name).toBeGreaterThan(0)
      for (const alias of entry.aliases) {
        expect(alias, entry.name).toBe(alias.toLowerCase())
        expect(alias.trim(), entry.name).toBe(alias)
        expect(owner.get(alias) ?? entry.name, `alias «${alias}»`).toBe(entry.name)
        owner.set(alias, entry.name)
      }
    }
  })

  it('has no bare ambiguous aliases', () => {
    const all = new Set(SKILL_DICT.flatMap((e) => e.aliases))
    for (const bad of ['c', 'r', 'с', 'си', 'node', 'less', 'solid', 'cv', 'ui', 'boost', 'mvp']) {
      expect(all.has(bad), bad).toBe(false)
    }
  })

  it('only uses known categories', () => {
    for (const entry of SKILL_DICT) {
      if (entry.category) expect(CATEGORIES, entry.name).toContain(entry.category)
    }
  })

  it('finds every plain alias and maps it to its own entry', () => {
    for (const entry of SKILL_DICT) {
      for (const alias of entry.aliases) {
        if (CONTEXT_ONLY.has(alias)) continue
        expect(names(`Знание ${alias}, опыт`), `alias «${alias}»`).toEqual([entry.name])
      }
    }
  })

  it('every alias is matched by the analyzer too', () => {
    for (const entry of SKILL_DICT) {
      const skill = toSkill(entry.name)
      for (const alias of entry.aliases) {
        expect(hasSkill(normalize(`стек: ${alias}; опыт`), skill), `alias «${alias}»`).toBe(true)
      }
    }
  })
})

describe('sk', () => {
  it('is re-exported from data/vacancies unchanged', () => {
    expect(skFromData).toBe(sk)
    expect(sk('TypeScript', 'TS', 'ts')).toEqual({ name: 'TypeScript', aliases: ['typescript', 'ts'] })
  })
})

describe('findSkills', () => {
  it('returns dictionary skills in order of first appearance without duplicates', () => {
    expect(names('PostgreSQL, React и TypeScript. Ещё раз react.js и Postgres, а также Docker')).toEqual([
      'PostgreSQL',
      'React',
      'TypeScript',
      'Docker',
    ])
  })

  it('returns canonical names with the dictionary aliases', () => {
    const [k8s] = findSkills('опыт с k8s')
    expect(k8s.name).toBe('Kubernetes')
    expect(k8s.aliases).toEqual(expect.arrayContaining(['kubernetes', 'k8s']))
    expect(k8s).not.toHaveProperty('category')
  })

  it('does not read the English verb «go» as the Go language', () => {
    expect(names('I want to go home')).not.toContain('Go')
    expect(names('We go to market in May')).not.toContain('Go')
    expect(names('Go to market strategy and go-to-market plans')).not.toContain('Go')
    expect(names('Ready to go further? Let us go!')).not.toContain('Go')
  })

  it('finds Go in a technical context', () => {
    expect(names('Go (Golang), gRPC')).toEqual(['Go', 'gRPC'])
    expect(names('язык Go')).toEqual(['Go'])
    expect(names('Ищем Go-разработчика в команду')).toEqual(['Go'])
    expect(names('Стек: Python, Go, Kafka')).toEqual(['Python', 'Go', 'Kafka'])
    expect(names('Experience with Go or Rust')).toEqual(['Go', 'Rust'])
    expect(names('пишем сервисы на golang')).toEqual(['Go'])
  })

  it('does not match «R» or «C» inside ordinary words or as stray letters', () => {
    expect(names('Research and Care about Customers, R&D department')).toEqual([])
    expect(names('Вариант C подходит, раздел R отчёта')).toEqual([])
    expect(names('River Cat rocks')).toEqual([])
  })

  it('matches C++ and C# separately from C', () => {
    expect(names('C++ и C#')).toEqual(['C++', 'C#'])
    expect(names('C++17, STL')).toEqual(['C++', 'STL'])
    expect(names('Кириллицей: С++ и С#')).toEqual(['C++', 'C#'])
    expect(names('C/C++ для embedded')).toEqual(['C', 'C++', 'Embedded'])
    expect(names('язык C, Linux')).toEqual(['C', 'Linux'])
    expect(names('Objective-C и Swift')).toEqual(['Objective-C', 'Swift'])
  })

  it('finds R only next to other analytics languages or as «язык R»', () => {
    expect(names('Python, R, SQL')).toEqual(['Python', 'R', 'SQL'])
    expect(names('Python/R')).toEqual(['Python', 'R'])
    expect(names('язык R и RStudio')).toEqual(['R'])
  })

  it('matches 1С in Cyrillic and Latin spelling', () => {
    expect(names('Программист 1С')).toEqual(['1С'])
    expect(names('1C developer')).toEqual(['1С'])
    expect(names('1С:Предприятие 8.3, СКД')).toEqual(['1С', 'СКД'])
    expect(names('2021c и 11c')).toEqual([])
  })

  it('handles punctuation-heavy names', () => {
    expect(names('C#/.NET, ASP.NET Core, Node.js, CI/CD, A/B-тесты')).toEqual([
      'C#',
      '.NET',
      'ASP.NET Core',
      'Node.js',
      'CI/CD',
      'A/B-тесты',
    ])
  })

  it('prefers the longest spelling', () => {
    expect(names('React Native')).toEqual(['React Native'])
    expect(names('MS SQL Server')).toEqual(['MS SQL'])
    expect(names('Spring Boot')).toEqual(['Spring'])
    expect(names('JavaScript')).toEqual(['JavaScript'])
    expect(names('Docker Compose')).toEqual(['Docker'])
  })

  it('matches «ё» spellings and Russian word forms', () => {
    expect(names('Вёрстка и нагрузочного тестирования')).toEqual(['Вёрстка', 'Нагрузочное тестирование'])
    expect(names('опыт построения микросервисов')).toEqual(['Микросервисы'])
  })

  it('reads REST only when it is written as an abbreviation', () => {
    expect(names('The rest of the team is in Berlin')).toEqual([])
    expect(names('Проектирование REST и GraphQL')).toEqual(['REST API', 'GraphQL'])
    expect(names('restful сервисы')).toEqual(['REST API'])
  })

  it('ignores skills that only appear inside links', () => {
    expect(names('Подробнее: https://example.com/jobs/python-django и www.example.com/docker')).toEqual([])
  })

  it('does not match inside other words', () => {
    expect(names('excellent javascripting, posts, mysqlish, gitter')).toEqual([])
  })

  it('returns an empty list for empty or non-text input', () => {
    expect(findSkills('')).toEqual([])
    expect(findSkills(undefined as unknown as string)).toEqual([])
  })

  it('scans a 60 000-character text well under 300 ms', () => {
    const text = 'Опыт разработки на Python и Go, знание PostgreSQL, Docker, Kubernetes; обычный текст без навыков. '
      .repeat(700)
      .slice(0, 60_000)
    findSkills(text) // warm-up: the first call pays for regex compilation
    const t = performance.now()
    const found = findSkills(text)
    expect(performance.now() - t).toBeLessThan(300)
    expect(found.map((s) => s.name)).toEqual(['Python', 'Go', 'PostgreSQL', 'Docker', 'Kubernetes'])
  })
})

describe('toSkill', () => {
  it('resolves names and aliases case-insensitively', () => {
    expect(toSkill('postgres').name).toBe('PostgreSQL')
    expect(toSkill('  K8S ').name).toBe('Kubernetes')
    expect(toSkill('ms sql server').name).toBe('MS SQL')
    expect(toSkill('golang').name).toBe('Go')
    expect(toSkill('c').name).toBe('C')
  })

  it('treats «ё» and «е», Latin 1c and Cyrillic 1с as the same', () => {
    expect(toSkill('верстка').name).toBe('Вёрстка')
    expect(toSkill('ВЁРСТКА').name).toBe('Вёрстка')
    expect(toSkill('1C').name).toBe('1С')
    expect(toSkill('1с').name).toBe('1С')
  })

  it('returns a copy that callers may change', () => {
    const a = toSkill('Docker')
    a.aliases.push('контейнеры')
    expect(toSkill('Docker').aliases).not.toContain('контейнеры')
  })

  it('falls back to a plain skill for unknown names', () => {
    expect(toSkill('  Коммуникабельность ')).toEqual({ name: 'Коммуникабельность', aliases: ['коммуникабельность'] })
  })
})

describe('inferCategory', () => {
  it.each([
    ['Frontend-разработчик (React)', 'Frontend'],
    ['Фронтенд-разработчик', 'Frontend'],
    ['JavaScript-разработчик', 'Frontend'],
    ['HTML-верстальщик', 'Frontend'],
    ['Бэкенд-разработчик', 'Backend'],
    ['Бекенд разработчик PHP', 'Backend'],
    ['Golang developer', 'Backend'],
    ['C#/.NET-разработчик', 'Backend'],
    ['Java-разработчик', 'Backend'],
    ['Node.js-разработчик', 'Backend'],
    ['Fullstack-разработчик (JS)', 'Backend'],
    ['iOS-разработчик', 'Mobile'],
    ['Разработчик мобильных приложений', 'Mobile'],
    ['Flutter developer', 'Mobile'],
    ['Аналитик данных', 'Data и ML'],
    ['Data Engineer', 'Data и ML'],
    ['Data Scientist', 'Data и ML'],
    ['ML-инженер', 'Data и ML'],
    ['Системный аналитик', 'Аналитика'],
    ['Бизнес-аналитик', 'Аналитика'],
    ['Продуктовый аналитик', 'Аналитика'],
    ['QA Automation Engineer (Python)', 'QA'],
    ['Инженер по тестированию', 'QA'],
    ['Тестировщик мобильных приложений', 'QA'],
    ['DevOps-инженер', 'DevOps'],
    ['SRE', 'DevOps'],
    ['Системный администратор Linux', 'DevOps'],
    ['UX/UI-дизайнер', 'Дизайн'],
    ['Product designer', 'Дизайн'],
    ['Product-менеджер', 'Менеджмент'],
    ['Руководитель проектов', 'Менеджмент'],
    ['Team Lead Backend', 'Менеджмент'],
    ['Project manager', 'Менеджмент'],
  ] as const)('%s → %s', (title, category) => {
    expect(inferCategory(title, [])).toBe(category)
  })

  it('falls back to the majority category of the skills', () => {
    expect(inferCategory('Разработчик', [toSkill('Android'), toSkill('Jetpack Compose'), toSkill('Git')])).toBe('Mobile')
    expect(inferCategory('Специалист', [toSkill('Figma'), toSkill('Прототипирование'), toSkill('PostgreSQL')])).toBe('Дизайн')
    expect(inferCategory('', findSkills('Docker, Kubernetes, Terraform, Python'))).toBe('DevOps')
  })

  it('returns «Другое» when nothing is known', () => {
    expect(inferCategory('Специалист', [])).toBe('Другое')
    expect(inferCategory('Специалист', [sk('Коммуникабельность')])).toBe('Другое')
  })

  it('agrees with the categories of the catalogue', () => {
    for (const v of DEMO_VACANCIES) {
      expect(inferCategory(v.title, v.requiredSkills), v.title).toBe(v.category)
    }
  })
})
