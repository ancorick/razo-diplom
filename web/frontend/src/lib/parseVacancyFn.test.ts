import { describe, expect, it } from 'vitest'
import { analyzeResume } from './analyzer'
import { parseVacancy, vacancyKey } from './parseVacancy'

const names = (list: Array<{ name: string }>) => list.map((s) => s.name)

const HH_DOTNET = `Middle C# разработчик
Компания «Северный ветер», Казань. Гибридный формат.

Обязанности:
- разработка микросервисов на .NET
- код-ревью

Требования:
- опыт коммерческой разработки на C# от 3 лет
- ASP.NET Core, Entity Framework
- PostgreSQL, Docker
- Git

Будет плюсом:
- Kubernetes
- RabbitMQ

Условия: ДМС, гибкий график.`

describe('parseVacancy', () => {
  it('reads a typical Russian vacancy into required and nice skills', () => {
    const d = parseVacancy(HH_DOTNET)
    expect(d.title).toMatch(/C#/)
    expect(d.level).toBe('Middle')
    expect(d.minYears).toBe(3)
    expect(d.format).toBe('Гибрид')
    expect(d.category).toBe('Backend')
    const req = names(d.requiredSkills)
    expect(req).toEqual(expect.arrayContaining(['C#', 'PostgreSQL', 'Docker']))
    expect(names(d.niceSkills)).toEqual(expect.arrayContaining(['Kubernetes']))
    expect(req).not.toContain('Kubernetes')
  })

  it('takes key skills and title from hints', () => {
    const d = parseVacancy('Описание вакансии без явных требований.', { title: 'Java-разработчик', keySkills: ['Java', 'Spring', 'SQL'] })
    expect(d.title).toBe('Java-разработчик')
    expect(names(d.requiredSkills)).toEqual(expect.arrayContaining(['Java']))
  })

  it('handles an English vacancy', () => {
    const d = parseVacancy(`Senior Python Engineer (remote)
Requirements:
- 5+ years of experience with Python
- Django or FastAPI, PostgreSQL
Nice to have: AWS, Terraform`)
    expect(d.level).toBe('Senior')
    expect(d.minYears).toBe(5)
    expect(d.format).toBe('Удалённо')
    expect(names(d.requiredSkills)).toContain('Python')
  })

  it('survives empty input', () => {
    const d = parseVacancy('')
    expect(d.title.length).toBeGreaterThan(0)
    expect(d.requiredSkills).toEqual([])
    expect(d.minYears).toBeGreaterThanOrEqual(0)
  })

  it('caps the number of skills', () => {
    const d = parseVacancy(`Требования: ${'JavaScript, TypeScript, React, Vue, Angular, Node.js, Python, Java, Go, PHP, SQL, PostgreSQL, MySQL, Redis, Docker, Kubernetes, Git, Linux'}`)
    expect(d.requiredSkills.length).toBeLessThanOrEqual(12)
    expect(d.niceSkills.length).toBeLessThanOrEqual(8)
  })

  it('produces a draft the analyzer can score', () => {
    const d = parseVacancy(HH_DOTNET)
    const vacancy = { ...d, id: 'x', active: true, createdAt: '2026-12-13T00:00:00Z' }
    const good = analyzeResume(vacancy, 'Иван Петров\nC# разработчик, 4 года. ASP.NET Core, Entity Framework, PostgreSQL, Docker, Git.', '')
    const bad = analyzeResume(vacancy, 'Анна Смирнова\nДизайнер интерфейсов, Figma, 2 года.', '')
    expect(good.score).toBeGreaterThan(bad.score)
  })
})

describe('vacancyKey', () => {
  it('groups the same role regardless of case, spaces and level', () => {
    expect(vacancyKey('1С-разработчик')).toBe(vacancyKey(' 1с-Разработчик '))
    expect(vacancyKey('Senior Rust-разработчик')).toBe(vacancyKey('Rust-разработчик'))
    expect(vacancyKey('Rust-разработчик')).not.toBe(vacancyKey('1С-разработчик'))
  })
})
