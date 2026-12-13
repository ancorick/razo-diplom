import { describe, expect, it } from 'vitest'
import {
  extractJobPosting,
  fetchVacancy,
  hhVacancyId,
  htmlToText,
  isPublicAddress,
  jobFetchPlugin,
  mapHhVacancy,
  vacancyMiddleware,
  validateTargetUrl,
} from './jobFetch.ts'

/* ---------- helpers: no test in this file touches the network ---------- */

const PUBLIC_IP = '93.184.216.34'

interface Call {
  url: string
  init: RequestInit
}

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>

function makeFetch(handler: Handler) {
  const calls: Call[] = []
  const impl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    calls.push({ url, init })
    return handler(url, init)
  }
  return { fetch: impl as unknown as typeof fetch, calls }
}

function makeLookup(table: Record<string, string[]> = {}) {
  const hosts: string[] = []
  const lookup = async (host: string) => {
    hosts.push(host)
    return table[host] ?? [PUBLIC_IP]
  }
  return { lookup, hosts }
}

const html = (body: string, status = 200, type = 'text/html; charset=utf-8') =>
  new Response(body, { status, headers: { 'content-type': type } })

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } })

function headerOf(call: Call, name: string): string | null {
  return new Headers(call.init.headers).get(name)
}

async function codeOfAsync(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (err) {
    return (err as { code?: string }).code ?? `no code: ${String(err)}`
  }
  return 'resolved'
}

function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return (err as { code?: string }).code ?? `no code: ${String(err)}`
  }
  return 'returned'
}

const LONG_DESCRIPTION =
  'Мы ищем разработчика в продуктовую команду. Предстоит проектировать сервисы, писать тесты и участвовать в ревью кода. ' +
  'Нужен уверенный опыт коммерческой разработки, знание SQL и понимание принципов построения распределённых систем. ' +
  'Предлагаем гибкий график, оплачиваемое обучение и современное оборудование.'

const jobPostingPage = (posting: unknown) =>
  `<!doctype html><html><head><title>Вакансия на сайте</title>
<script type="application/ld+json">${JSON.stringify(posting)}</script>
</head><body><header>Шапка сайта</header><main><h1>Вакансия</h1></main></body></html>`

const POSTING = {
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Backend-разработчик',
  hiringOrganization: { '@type': 'Organization', name: 'ООО Ромашка' },
  jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Казань' } },
  description: `<p>${LONG_DESCRIPTION}</p><ul><li>Go</li><li>PostgreSQL</li></ul>`,
  skills: 'Go, PostgreSQL, Kubernetes',
  experienceRequirements: { '@type': 'OccupationalExperienceRequirements', monthsOfExperience: 36 },
  employmentType: 'FULL_TIME',
  jobLocationType: 'TELECOMMUTE',
}

/* ---------- address classification ---------- */

describe('isPublicAddress', () => {
  it.each([
    '0.0.0.0',
    '0.1.2.3',
    '10.0.0.1',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '127.255.255.254',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.8',
    '192.168.1.1',
    '198.18.0.1',
    '198.19.255.255',
    '224.0.0.1',
    '239.255.255.250',
    '240.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '[::1]',
    '0:0:0:0:0:0:0:1',
    'fc00::1',
    'fd12:3456:789a::1',
    'fe80::1',
    'fe80::1%eth0',
    'febf::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:10.0.0.1',
    '::ffff:169.254.169.254',
    '0:0:0:0:0:ffff:c0a8:0101',
    '::127.0.0.1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::1',
    '2001:db8::1',
  ])('treats %s as non-public', (ip) => {
    expect(isPublicAddress(ip)).toBe(false)
  })

  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '93.184.216.34',
    '100.63.255.255',
    '100.128.0.1',
    '172.15.255.255',
    '172.32.0.1',
    '192.167.255.255',
    '192.169.0.1',
    '198.17.255.255',
    '198.20.0.1',
    '223.255.255.255',
    '2606:4700:4700::1111',
    '2a02:6b8::2:242',
    '[2001:4860:4860::8888]',
    '::ffff:8.8.8.8',
  ])('treats %s as public', (ip) => {
    expect(isPublicAddress(ip)).toBe(true)
  })

  it.each(['', 'not-an-ip', 'example.com', '1.2.3', '999.1.1.1', '1.2.3.4.5', ':::1', 'fe80::zz'])(
    'rejects %j, which is not an IP address at all',
    (value) => {
      expect(isPublicAddress(value)).toBe(false)
    },
  )
})

/* ---------- URL validation ---------- */

describe('validateTargetUrl', () => {
  it('returns the parsed URL for a normal vacancy link', () => {
    const url = validateTargetUrl('https://hh.ru/vacancy/123?from=search')
    expect(url).toBeInstanceOf(URL)
    expect(url.href).toBe('https://hh.ru/vacancy/123?from=search')
  })

  it('trims surrounding whitespace and allows non-default ports', () => {
    expect(validateTargetUrl('  http://example.com:8080/job  ').href).toBe('http://example.com:8080/job')
  })

  it.each([
    '',
    '   ',
    'not a url',
    'hh.ru/vacancy/1',
    '//example.com/job',
    'http://',
    'ftp://example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:text/html,<p>x</p>',
    'https://user:pass@example.com/',
    'https://user@example.com/',
    `https://example.com/${'a'.repeat(5000)}`,
  ])('rejects %j as bad_url', (raw) => {
    expect(codeOf(() => validateTargetUrl(raw))).toBe('bad_url')
  })

  it.each([
    'http://localhost/',
    'http://LOCALHOST:5173/',
    'http://localhost./',
    'http://app.localhost/',
    'http://printer.local/',
    'http://db.internal/',
    'http://127.0.0.1/',
    'http://127.0.0.1:5173/',
    'http://127.1/',
    'http://0x7f.0.0.1/',
    'http://2130706433/',
    'http://017700000001/',
    'http://0/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fd00::1]/',
    'http://169.254.169.254/latest/meta-data/',
    'http://192.168.0.1/',
    'https://10.1.2.3/',
  ])('rejects %j as blocked', (raw) => {
    expect(codeOf(() => validateTargetUrl(raw))).toBe('blocked')
  })

  it('throws an error that carries the HTTP status and a Russian message', () => {
    try {
      validateTargetUrl('ftp://example.com')
      expect.unreachable()
    } catch (err) {
      expect(err).toBeInstanceOf(Error)
      expect(err).toMatchObject({ code: 'bad_url', status: 400 })
      expect((err as Error).message).toMatch(/http:\/\/ или https:\/\//)
    }
  })
})

/* ---------- HTML to text ---------- */

describe('htmlToText', () => {
  it('puts paragraphs and list items on their own lines', () => {
    const text = htmlToText('<p>Обязанности:</p><ul><li>Писать <b>код</b></li><li>Ревью</li></ul><p>Условия<br>ДМС</p>')
    expect(text).toBe('Обязанности:\nПисать код\nРевью\nУсловия\nДМС')
  })

  it('keeps inline markup on one line and collapses whitespace', () => {
    expect(htmlToText('<div>  Py<b>thon</b>\n   и   <a href="x">Django</a>\t3+ года </div>')).toBe('Python и Django 3+ года')
  })

  it('decodes named and numeric entities', () => {
    const text = htmlToText(
      '<p>&laquo;R&amp;D&raquo; &mdash; C&#43;&#x2B;&nbsp;/&nbsp;C&#35; &lt;b&gt; &quot;q&quot; &#39;s&#39; &#1071; &unknown; &amp</p>',
    )
    expect(text).toBe('«R&D» — C++ / C# <b> "q" \'s\' Я &unknown; &amp')
  })

  it('drops scripts, styles, comments and page chrome', () => {
    const text = htmlToText(`
      <head><title>Заголовок вкладки</title><style>p { color: red }</style></head>
      <header><a href="/">Логотип</a></header>
      <nav><ul><li>Меню</li></ul></nav>
      <!-- комментарий <p>не текст</p> -->
      <script>var s = "</p><p>не текст"; if (1 < 2 && 3 > 1) { document.write('<header>') }</script>
      <noscript>Включите JavaScript</noscript>
      <svg><title>иконка</title><path d="M0 0"/></svg>
      <p>Текст вакансии</p>
      <form><label>Имя</label><input name="n"><button>Отправить</button></form>
      <footer>Подвал</footer>`)
    expect(text).toBe('Текст вакансии')
  })

  it('handles nested skipped elements and attributes that contain ">"', () => {
    const text = htmlToText('<nav><div><nav>внутри</nav>ещё меню</div></nav><p title="a > b" data-x=\'>\'>Видно</p>')
    expect(text).toBe('Видно')
  })

  it('removes soft hyphens and zero-width characters', () => {
    expect(htmlToText('<p>раз&shy;работ\u200bчик\u00ad и\ufeff тестировщик</p>')).toBe('разработчик и тестировщик')
  })

  it('keeps a stray "<" as text', () => {
    expect(htmlToText('<p>опыт < 3 лет и 2 << 3</p>')).toBe('опыт < 3 лет и 2 << 3')
  })

  it('caps its input at 2 MB', () => {
    const text = htmlToText(`<p>начало</p>${'x'.repeat(2 * 1024 * 1024)}<p>КОНЕЦ</p>`)
    expect(text.startsWith('начало')).toBe(true)
    expect(text).not.toContain('КОНЕЦ')
  })

  it.each([
    ['"<" characters', '<'.repeat(2_000_000)],
    ['unterminated tags', '<a '.repeat(700_000)],
    ['unterminated comments', '<!--'.repeat(500_000)],
    ['unterminated scripts', '<script>'.repeat(250_000)],
    ['unterminated quoted attributes', '<a href="'.repeat(220_000)],
    ['ampersands', '&'.repeat(2_000_000)],
    ['nested skipped elements', '<nav>'.repeat(400_000)],
    ['whitespace', ' \n'.repeat(1_000_000)],
  ])('stays linear on 2 MB of %s', (_name, input) => {
    const started = performance.now()
    const text = htmlToText(input)
    expect(typeof text).toBe('string')
    expect(performance.now() - started).toBeLessThan(1000)
  })
})

/* ---------- schema.org JobPosting ---------- */

describe('extractJobPosting', () => {
  it('maps a plain JobPosting object', () => {
    expect(extractJobPosting(jobPostingPage(POSTING))).toEqual({
      title: 'Backend-разработчик',
      company: 'ООО Ромашка',
      location: 'Казань',
      text: `${LONG_DESCRIPTION}\nGo\nPostgreSQL`,
      keySkills: ['Go', 'PostgreSQL', 'Kubernetes'],
      experience: 'От 3 лет',
      schedule: 'Полная занятость, Удалённая работа',
    })
  })

  it('finds a JobPosting inside @graph, with an array @type and an array jobLocation', () => {
    const page = jobPostingPage({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: 'Jobs' },
        { '@type': 'BreadcrumbList', itemListElement: [] },
        {
          '@type': ['JobPosting', 'Thing'],
          title: 'Data engineer',
          hiringOrganization: 'Acme GmbH',
          jobLocation: [
            { '@type': 'Place', address: { addressLocality: 'Berlin' } },
            { '@type': 'Place', address: { addressLocality: 'Hamburg' } },
          ],
          description: 'Build pipelines',
          skills: ['Spark', { '@type': 'DefinedTerm', name: 'Airflow' }, 'Spark'],
          experienceRequirements: 'Опыт от 2 лет',
          employmentType: ['PART_TIME', 'CONTRACTOR'],
        },
      ],
    })
    expect(extractJobPosting(page)).toEqual({
      title: 'Data engineer',
      company: 'Acme GmbH',
      location: 'Berlin, Hamburg',
      text: 'Build pipelines',
      keySkills: ['Spark', 'Airflow'],
      experience: 'Опыт от 2 лет',
      schedule: 'Частичная занятость, Проектная работа',
    })
  })

  it('finds a JobPosting in a top-level array, skipping broken and unrelated blocks', () => {
    const page = `<html><head>
      <script type="application/ld+json">{ this is not json </script>
      <script type="application/ld+json">{"@type":"Organization","name":"Сайт"}</script>
      <script>window.__DATA__ = {"@type":"JobPosting","title":"не из ld+json"}</script>
      <script type='application/ld+json'>${JSON.stringify([{ '@type': 'WebPage' }, { ...POSTING, title: 'QA-инженер' }])}</script>
      </head><body></body></html>`
    expect(extractJobPosting(page)?.title).toBe('QA-инженер')
  })

  it('unescapes a description whose HTML is entity-encoded', () => {
    const page = jobPostingPage({
      '@type': 'JobPosting',
      title: 'Аналитик',
      description: '&lt;p&gt;Задачи:&lt;/p&gt;&lt;ul&gt;&lt;li&gt;SQL &amp;amp; BI&lt;/li&gt;&lt;li&gt;Отчёты&lt;/li&gt;&lt;/ul&gt;',
    })
    expect(extractJobPosting(page)?.text).toBe('Задачи:\nSQL & BI\nОтчёты')
  })

  it('keeps the line breaks of a plain-text description', () => {
    const page = jobPostingPage({ '@type': 'JobPosting', title: 'Курьер', description: 'Задачи:\r\n- доставка заказов\n\n- работа с кассой' })
    expect(extractJobPosting(page)?.text).toBe('Задачи:\n- доставка заказов\n- работа с кассой')
  })

  it('fills unknown fields with empty values', () => {
    expect(extractJobPosting(jobPostingPage({ '@type': 'JobPosting', title: 'Стажёр' }))).toEqual({
      title: 'Стажёр',
      company: '',
      location: '',
      text: '',
      keySkills: [],
      experience: '',
      schedule: '',
    })
  })

  it.each([
    [0, 'Без опыта'],
    [6, 'От 6 месяцев'],
    [12, 'От 1 года'],
    [18, 'От 18 месяцев'],
    [24, 'От 2 лет'],
    [60, 'От 5 лет'],
  ])('words %i months of experience as %j', (months, expected) => {
    const page = jobPostingPage({ '@type': 'JobPosting', title: 'x', experienceRequirements: { monthsOfExperience: months } })
    expect(extractJobPosting(page)?.experience).toBe(expected)
  })

  it('returns null when the page has no JobPosting', () => {
    expect(extractJobPosting('<html><body><p>Просто страница</p></body></html>')).toBeNull()
    expect(extractJobPosting(jobPostingPage({ '@type': 'Article', headline: 'Новость' }))).toBeNull()
  })
})

/* ---------- hh.ru ---------- */

const HH_VACANCY = {
  id: '123456789',
  premium: false,
  name: 'Python-разработчик (Middle)',
  area: { id: '1', name: 'Москва', url: 'https://api.hh.ru/areas/1' },
  salary: { from: 180000, to: 250000, currency: 'RUR', gross: false },
  type: { id: 'open', name: 'Открытая' },
  address: null,
  experience: { id: 'between1And3', name: 'От 1 года до 3 лет' },
  schedule: { id: 'remote', name: 'Удаленная работа' },
  employment: { id: 'full', name: 'Полная занятость' },
  work_format: [{ id: 'REMOTE', name: 'Удалённо' }],
  description:
    '<p><strong>Обязанности:</strong></p> <ul> <li>Разработка и поддержка сервисов на Python &amp; FastAPI;</li> ' +
    '<li>Проектирование REST API;</li> </ul> <p><strong>Требования:</strong></p> <ul> <li>Опыт от 2 лет;</li> ' +
    '<li>PostgreSQL, Docker.</li> </ul>',
  branded_description: null,
  key_skills: [{ name: 'Python' }, { name: 'FastAPI' }, { name: 'PostgreSQL' }, { name: 'Docker' }],
  archived: false,
  employer: { id: '1455', name: 'ООО «Ромашка»', url: 'https://api.hh.ru/employers/1455', trusted: true },
  published_at: '2026-12-01T10:15:00+0300',
  alternate_url: 'https://hh.ru/vacancy/123456789',
}

describe('hhVacancyId', () => {
  it.each([
    ['https://hh.ru/vacancy/123456789', '123456789'],
    ['https://hh.ru/vacancy/123456789?query=python&hhtmFrom=vacancy_search_list', '123456789'],
    ['https://hh.ru/vacancy/42/', '42'],
    ['https://spb.hh.ru/vacancy/777', '777'],
    ['https://m.hh.ru/vacancy/777', '777'],
    ['https://www.hh.ru/vacancy/777', '777'],
    ['https://hh.kz/vacancy/555', '555'],
    ['https://tashkent.hh.uz/vacancy/556', '556'],
    ['https://rabota.by/vacancy/557', '557'],
    ['https://headhunter.ge/vacancy/558', '558'],
  ])('reads the id from %s', (raw, id) => {
    expect(hhVacancyId(new URL(raw))).toBe(id)
  })

  it.each([
    'https://hh.ru/',
    'https://hh.ru/vacancies/python',
    'https://hh.ru/employer/1455',
    'https://hh.ru/vacancy/abc',
    'https://hh.ru/vacancy/12abc',
    'https://nothh.ru/vacancy/123',
    'https://hh.ru.evil.example/vacancy/123',
    'https://example.com/vacancy/123',
  ])('returns null for %s', (raw) => {
    expect(hhVacancyId(new URL(raw))).toBeNull()
  })
})

describe('mapHhVacancy', () => {
  it('maps the public API answer to a FetchedVacancy', () => {
    expect(mapHhVacancy(HH_VACANCY, 'https://hh.ru/vacancy/123456789')).toEqual({
      url: 'https://hh.ru/vacancy/123456789',
      site: 'hh.ru',
      title: 'Python-разработчик (Middle)',
      company: 'ООО «Ромашка»',
      location: 'Москва',
      text:
        'Обязанности:\nРазработка и поддержка сервисов на Python & FastAPI;\nПроектирование REST API;\n' +
        'Требования:\nОпыт от 2 лет;\nPostgreSQL, Docker.',
      keySkills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker'],
      experience: 'От 1 года до 3 лет',
      schedule: 'Удаленная работа',
    })
  })

  it('joins schedule and work formats that say different things', () => {
    const vacancy = mapHhVacancy(
      {
        ...HH_VACANCY,
        schedule: { id: 'fullDay', name: 'Полный день' },
        work_format: [
          { id: 'ON_SITE', name: 'На месте работодателя' },
          { id: 'HYBRID', name: 'Гибрид' },
        ],
      },
      'https://www.hh.ru/vacancy/123456789',
    )
    expect(vacancy.schedule).toBe('Полный день, На месте работодателя, Гибрид')
    expect(vacancy.site).toBe('hh.ru')
  })

  it('tolerates missing optional parts', () => {
    const vacancy = mapHhVacancy(
      { name: 'Курьер', description: '<p>Доставка заказов</p>', employer: null, area: null, key_skills: null },
      'https://hh.kz/vacancy/5',
    )
    expect(vacancy).toEqual({
      url: 'https://hh.kz/vacancy/5',
      site: 'hh.kz',
      title: 'Курьер',
      company: '',
      location: '',
      text: 'Доставка заказов',
      keySkills: [],
      experience: '',
      schedule: '',
    })
  })

  it.each([null, 'строка', [], {}, { errors: [{ type: 'captcha_required' }] }, { name: 'Без описания', description: '' }])(
    'rejects %j as unsupported',
    (value) => {
      expect(codeOf(() => mapHhVacancy(value, 'https://hh.ru/vacancy/1'))).toBe('unsupported')
    },
  )
})

/* ---------- the whole pipeline ---------- */

describe('fetchVacancy', () => {
  it('rejects a bad URL before any lookup or request', async () => {
    const { fetch, calls } = makeFetch(() => html('x'))
    const { lookup, hosts } = makeLookup()
    expect(await codeOfAsync(fetchVacancy('ftp://example.com/job', { fetch, lookup }))).toBe('bad_url')
    expect(await codeOfAsync(fetchVacancy('http://127.0.0.1:5173/', { fetch, lookup }))).toBe('blocked')
    expect(calls).toHaveLength(0)
    expect(hosts).toHaveLength(0)
  })

  it('blocks a hostname that resolves to a private address', async () => {
    const { fetch, calls } = makeFetch(() => html('x'))
    const { lookup } = makeLookup({ 'intranet.example': ['10.0.0.5'] })
    expect(await codeOfAsync(fetchVacancy('https://intranet.example/jobs/1', { fetch, lookup }))).toBe('blocked')
    expect(calls).toHaveLength(0)
  })

  it('blocks a hostname when any one of its addresses is private', async () => {
    const { fetch, calls } = makeFetch(() => html('x'))
    const { lookup } = makeLookup({ 'rebind.example': [PUBLIC_IP, '::ffff:127.0.0.1'] })
    expect(await codeOfAsync(fetchVacancy('https://rebind.example/', { fetch, lookup }))).toBe('blocked')
    expect(calls).toHaveLength(0)
  })

  it('reports a host that does not resolve as an upstream failure', async () => {
    const { fetch } = makeFetch(() => html('x'))
    const lookup = async () => {
      throw Object.assign(new Error('getaddrinfo ENOTFOUND nope.example'), { code: 'ENOTFOUND' })
    }
    expect(await codeOfAsync(fetchVacancy('https://nope.example/', { fetch, lookup }))).toBe('upstream')
    expect(await codeOfAsync(fetchVacancy('https://nope.example/', { fetch, lookup: async () => [] }))).toBe('upstream')
  })

  it('extracts a JobPosting from a generic page', async () => {
    const { fetch, calls } = makeFetch(() => html(jobPostingPage(POSTING)))
    const { lookup, hosts } = makeLookup()
    const vacancy = await fetchVacancy('https://www.jobs.example/v/1?utm=x', { fetch, lookup })
    expect(vacancy).toEqual({
      url: 'https://www.jobs.example/v/1?utm=x',
      site: 'jobs.example',
      title: 'Backend-разработчик',
      company: 'ООО Ромашка',
      location: 'Казань',
      text: `${LONG_DESCRIPTION}\nGo\nPostgreSQL`,
      keySkills: ['Go', 'PostgreSQL', 'Kubernetes'],
      experience: 'От 3 лет',
      schedule: 'Полная занятость, Удалённая работа',
    })
    expect(hosts).toEqual(['www.jobs.example'])
    expect(calls).toHaveLength(1)
  })

  it('sends a browser-like request without cookies and with manual redirects', async () => {
    const { fetch, calls } = makeFetch(() => html(jobPostingPage(POSTING)))
    await fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup })
    const [call] = calls
    expect(call.init.redirect).toBe('manual')
    expect(call.init.signal).toBeInstanceOf(AbortSignal)
    expect(headerOf(call, 'user-agent')).toMatch(/^Mozilla\/5\.0 /)
    // what a browser sends for a navigation; hh.ru answers 406 as soon as application/json is listed here
    expect(headerOf(call, 'accept')).toBe('text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8')
    expect(headerOf(call, 'accept-language')).toBe('ru,en;q=0.8')
    expect(headerOf(call, 'cookie')).toBeNull()
    expect(headerOf(call, 'authorization')).toBeNull()
    expect(headerOf(call, 'referer')).toBeNull()
  })

  it('follows redirects, re-validating every hop, and reports the final URL', async () => {
    const { fetch, calls } = makeFetch((url) => {
      if (url === 'http://jobs.example/v/1') return redirect('https://jobs.example/v/1', 301)
      if (url === 'https://jobs.example/v/1') return redirect('/vacancy/1-backend')
      return html(jobPostingPage(POSTING))
    })
    const { lookup, hosts } = makeLookup()
    const vacancy = await fetchVacancy('http://jobs.example/v/1', { fetch, lookup })
    expect(vacancy.url).toBe('https://jobs.example/vacancy/1-backend')
    expect(calls.map((c) => c.url)).toEqual([
      'http://jobs.example/v/1',
      'https://jobs.example/v/1',
      'https://jobs.example/vacancy/1-backend',
    ])
    expect(hosts).toHaveLength(3)
  })

  it('blocks a redirect to a private IP without requesting it', async () => {
    const { fetch, calls } = makeFetch(() => redirect('http://169.254.169.254/latest/meta-data/'))
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }))).toBe('blocked')
    expect(calls.map((c) => c.url)).toEqual(['https://jobs.example/v/1'])
  })

  it('blocks a redirect to a hostname that resolves to a private address', async () => {
    const { fetch, calls } = makeFetch(() => redirect('https://evil.example/steal'))
    const { lookup } = makeLookup({ 'evil.example': ['192.168.1.10'] })
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup }))).toBe('blocked')
    expect(calls).toHaveLength(1)
  })

  it('does not follow a redirect to a non-http scheme', async () => {
    const { fetch, calls } = makeFetch(() => redirect('file:///etc/passwd'))
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }))).toBe('upstream')
    expect(calls).toHaveLength(1)
  })

  it('gives up on a redirect loop after 4 hops', async () => {
    const { fetch, calls } = makeFetch((url) => redirect(url.endsWith('/a') ? '/b' : '/a'))
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/a', { fetch, lookup: makeLookup().lookup }))).toBe('upstream')
    expect(calls).toHaveLength(5)
  })

  it('still succeeds when the page is exactly 4 redirects away', async () => {
    const { fetch } = makeFetch((url) => {
      const step = Number(new URL(url).searchParams.get('n') ?? '0')
      return step < 4 ? redirect(`/v?n=${step + 1}`) : html(jobPostingPage(POSTING))
    })
    const vacancy = await fetchVacancy('https://jobs.example/v', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.url).toBe('https://jobs.example/v?n=4')
  })

  it('maps upstream 404 and 410 to not_found', async () => {
    for (const status of [404, 410]) {
      const { fetch } = makeFetch(() => html('<h1>Not found</h1>', status))
      expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }))).toBe('not_found')
    }
  })

  it('maps other upstream statuses and network errors to upstream', async () => {
    const forbidden = makeFetch(() => html('<h1>Forbidden</h1>', 403))
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch: forbidden.fetch, lookup: makeLookup().lookup }))).toBe(
      'upstream',
    )
    const broken = makeFetch(() => {
      throw new TypeError('fetch failed')
    })
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch: broken.fetch, lookup: makeLookup().lookup }))).toBe(
      'upstream',
    )
  })

  it('never puts upstream error text into its own error message', async () => {
    const { fetch } = makeFetch(() => html('<h1>SECRET-UPSTREAM-BODY</h1>', 500))
    const err = await fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }).catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('SECRET')
    expect(JSON.stringify(err)).not.toContain('SECRET')
  })

  it('rejects a body over 2 MB by its declared length', async () => {
    const { fetch } = makeFetch(
      () => new Response('<p>short</p>', { headers: { 'content-type': 'text/html', 'content-length': String(2 * 1024 * 1024 + 1) } }),
    )
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }))).toBe('too_large')
  })

  it('stops reading a streamed body once it passes 2 MB', async () => {
    let pulled = 0
    let cancelled = false
    const chunk = new Uint8Array(256 * 1024).fill(0x61)
    const { fetch } = makeFetch(() => {
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          pulled += 1
          controller.enqueue(chunk)
        },
        cancel() {
          cancelled = true
        },
      })
      return new Response(body, { headers: { 'content-type': 'text/html' } })
    })
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }))).toBe('too_large')
    expect(cancelled).toBe(true)
    expect(pulled).toBeLessThan(16)
  })

  it('times out when the site does not answer', async () => {
    const { fetch } = makeFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
        }),
    )
    const started = performance.now()
    const code = await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup, timeoutMs: 40 }))
    expect(code).toBe('timeout')
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('times out even when the fetch implementation ignores the abort signal', async () => {
    const { fetch } = makeFetch(() => new Promise<Response>(() => {}))
    const code = await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup, timeoutMs: 40 }))
    expect(code).toBe('timeout')
  })

  it('times out when the DNS lookup hangs', async () => {
    const { fetch, calls } = makeFetch(() => html('x'))
    const lookup = () => new Promise<string[]>(() => {})
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup, timeoutMs: 40 }))).toBe('timeout')
    expect(calls).toHaveLength(0)
  })

  it('times out when the body stalls halfway', async () => {
    const { fetch } = makeFetch(() => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('<html><body><p>начало'))
        },
      })
      return new Response(body, { headers: { 'content-type': 'text/html' } })
    })
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup, timeoutMs: 40 }))).toBe(
      'timeout',
    )
  })

  it('rejects content that is neither HTML nor JSON', async () => {
    // the body would be a perfectly readable vacancy: only the declared type makes it unacceptable
    const body = new TextEncoder().encode(jobPostingPage(POSTING))
    for (const type of ['application/pdf', 'image/png', 'text/plain; charset=utf-8', 'application/octet-stream', '']) {
      const { fetch } = makeFetch(() => new Response(body, { headers: type ? { 'content-type': type } : {} }))
      expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1.pdf', { fetch, lookup: makeLookup().lookup }))).toBe('unsupported')
    }
  })

  it('falls back to og:title and the <main> text when there is no JobPosting', async () => {
    const page = `<!doctype html><html><head>
      <title>Frontend-разработчик — работа в Самаре | Сайт вакансий</title>
      <meta content="Frontend-разработчик (React)" property="og:title">
      <script>window.__STATE__ = {"text":"<main>не тот текст</main>"}</script>
      </head><body>
      <header><h1>Сайт вакансий</h1></header>
      <nav><a href="/">Главная</a><a href="/jobs">Вакансии</a></nav>
      <div class="banner">Скачайте наше приложение</div>
      <main>
        <h1>Frontend-разработчик (React)</h1>
        <p>${LONG_DESCRIPTION}</p>
        <ul><li>React &amp; TypeScript</li><li>Вёрстка</li></ul>
        <form><input name="email"><button>Откликнуться</button></form>
      </main>
      <footer>© Сайт вакансий</footer>
      </body></html>`
    const { fetch } = makeFetch(() => html(page))
    const vacancy = await fetchVacancy('https://jobs.example/v/7', { fetch, lookup: makeLookup().lookup })
    expect(vacancy).toEqual({
      url: 'https://jobs.example/v/7',
      site: 'jobs.example',
      title: 'Frontend-разработчик (React)',
      company: '',
      location: '',
      text: `Frontend-разработчик (React)\n${LONG_DESCRIPTION}\nReact & TypeScript\nВёрстка`,
      keySkills: [],
      experience: '',
      schedule: '',
    })
  })

  it('uses <title> and <article> when there is no og:title and no <main>', async () => {
    const page = `<html><head><title>
        Аналитик данных &mdash; Компания
      </title></head><body><div>Меню сайта и реклама</div>
      <article><p>${LONG_DESCRIPTION}</p></article></body></html>`
    const { fetch } = makeFetch(() => html(page))
    const vacancy = await fetchVacancy('https://jobs.example/v/8', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.title).toBe('Аналитик данных — Компания')
    expect(vacancy.text).toBe(LONG_DESCRIPTION)
  })

  it('uses the whole body when there is neither <main> nor <article>', async () => {
    const { fetch } = makeFetch(() => html(`<html><head><title>Вакансия</title></head><body><div><p>${LONG_DESCRIPTION}</p></div></body></html>`))
    const vacancy = await fetchVacancy('https://jobs.example/v/9', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.text).toBe(LONG_DESCRIPTION)
  })

  it('takes the page text when the JobPosting has no usable description', async () => {
    const page = `<html><head><script type="application/ld+json">${JSON.stringify({ ...POSTING, description: 'См. на сайте' })}</script>
      </head><body><main><p>${LONG_DESCRIPTION}</p></main></body></html>`
    const { fetch } = makeFetch(() => html(page))
    const vacancy = await fetchVacancy('https://jobs.example/v/10', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.title).toBe('Backend-разработчик')
    expect(vacancy.company).toBe('ООО Ромашка')
    expect(vacancy.text).toBe(LONG_DESCRIPTION)
  })

  it('reports a page with too little text as unsupported', async () => {
    const spa = '<!doctype html><html><head><title>Jobs</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>'
    const captcha = '<html><body><main><h1>Подтвердите, что вы не робот</h1><form><input name="c"></form></main></body></html>'
    for (const page of [spa, captcha]) {
      const { fetch } = makeFetch(() => html(page))
      expect(await codeOfAsync(fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup }))).toBe('unsupported')
    }
  })

  it('caps the text at 30 000 characters', async () => {
    const page = `<html><body><main>${`<p>${'слово '.repeat(40)}</p>`.repeat(400)}</main></body></html>`
    const { fetch } = makeFetch(() => html(page))
    const vacancy = await fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.text.length).toBeLessThanOrEqual(30_000)
    expect(vacancy.text.length).toBeGreaterThan(29_000)
  })

  it('decodes a windows-1251 page', async () => {
    const cp1251 = (s: string) =>
      Uint8Array.from([...s].map((ch) => {
        const code = ch.charCodeAt(0)
        if (code === 0x401) return 0xa8
        if (code === 0x451) return 0xb8
        return code >= 0x410 && code <= 0x44f ? code - 0x410 + 0xc0 : code
      }))
    const text = 'Требуется инженер по тестированию. '.repeat(8).trim()
    const body = cp1251(`<html><head><meta charset="windows-1251"><title>Инженер</title></head><body><main><p>${text}</p></main></body></html>`)
    const { fetch } = makeFetch(() => new Response(body, { headers: { 'content-type': 'text/html' } }))
    const vacancy = await fetchVacancy('https://jobs.example/v/1', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.title).toBe('Инженер')
    expect(vacancy.text).toBe(text)
  })

  it('reads a JobPosting served directly as JSON', async () => {
    const { fetch } = makeFetch(() => json(POSTING))
    const vacancy = await fetchVacancy('https://jobs.example/api/v/1.json', { fetch, lookup: makeLookup().lookup })
    expect(vacancy.title).toBe('Backend-разработчик')
    const other = makeFetch(() => json({ hello: 'world' }))
    expect(await codeOfAsync(fetchVacancy('https://jobs.example/x.json', { fetch: other.fetch, lookup: makeLookup().lookup }))).toBe(
      'unsupported',
    )
  })

  describe('hh.ru', () => {
    it('asks the public API and maps its answer', async () => {
      const { fetch, calls } = makeFetch(() => json(HH_VACANCY))
      const { lookup, hosts } = makeLookup()
      const vacancy = await fetchVacancy('https://spb.hh.ru/vacancy/123456789?query=python&hhtmFrom=vacancy_search_list', { fetch, lookup })
      expect(calls.map((c) => c.url)).toEqual(['https://api.hh.ru/vacancies/123456789'])
      expect(hosts).toEqual(['api.hh.ru'])
      expect(calls[0].init.redirect).toBe('manual')
      expect(headerOf(calls[0], 'user-agent')).toBe('CVMatch/0.1 (educational project)')
      expect(headerOf(calls[0], 'cookie')).toBeNull()
      expect(vacancy).toMatchObject({
        url: 'https://spb.hh.ru/vacancy/123456789?query=python&hhtmFrom=vacancy_search_list',
        site: 'spb.hh.ru',
        title: 'Python-разработчик (Middle)',
        company: 'ООО «Ромашка»',
        location: 'Москва',
        keySkills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker'],
        experience: 'От 1 года до 3 лет',
        schedule: 'Удаленная работа',
      })
      expect(vacancy.text).toContain('Проектирование REST API;')
    })

    it.each([403, 401, 429, 500])('falls back to the HTML page when the API answers %i', async (status) => {
      const { fetch, calls } = makeFetch((url) =>
        url.startsWith('https://api.hh.ru/')
          ? json({ errors: [{ type: 'forbidden' }], request_id: 'abc' }, status)
          : html(jobPostingPage({ ...POSTING, title: 'Python-разработчик' })),
      )
      const vacancy = await fetchVacancy('https://hh.ru/vacancy/123456789?from=share', { fetch, lookup: makeLookup().lookup })
      expect(calls.map((c) => c.url)).toEqual(['https://api.hh.ru/vacancies/123456789', 'https://hh.ru/vacancy/123456789?from=share'])
      expect(headerOf(calls[1], 'user-agent')).toMatch(/^Mozilla\/5\.0 /)
      expect(vacancy.title).toBe('Python-разработчик')
      expect(vacancy.site).toBe('hh.ru')
      expect(vacancy.keySkills).toEqual(['Go', 'PostgreSQL', 'Kubernetes'])
    })

    // What hh.ru serves today: a JobPosting without skills / experience, which sit in the markup instead.
    const HH_PAGE = `<!doctype html><html><head><title>Вакансия Тестировщик в Москве</title>
      <script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org/',
        '@type': 'JobPosting',
        title: 'Инженер по автоматизированному тестированию',
        hiringOrganization: { '@type': 'Organization', name: 'Тест Лаб' },
        employmentType: ['FULL_TIME'],
        jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Москва' } },
        description: `<p>${LONG_DESCRIPTION}</p>`,
      })}</script></head><body><main>
      <div class="a"><dl><dt>Опыт работы<!-- -->: </dt><dd><span data-qa="vacancy-experience">1–3 года</span></dd></dl></div>
      <div data-qa="common-employment-text" class="b"><div class="c"><span>Полная занятость</span></div></div>
      <div data-qa="work-formats-text" class="b"><dl class="d"><dt>Формат работы<!-- -->: </dt><dd>удалённо или гибрид</dd></dl></div>
      <div data-qa="vacancy-description"><p>${LONG_DESCRIPTION}</p></div>
      <ul class="skills"><li class="item" data-qa="skills-element"><div class="tag"><div class="tag__label">Автоматизированное тестирование</div></div></li
      ><li class="item" data-qa="skills-element"><div class="tag"><div class="tag__label">Python</div></div></li
      ><li class="item" data-qa="skills-element"><div class="tag"><div class="tag__label">CI/CD &amp; Docker</div></div></li
      ><li class="item" data-qa="skills-element"><div class="tag"><div class="tag__label">Python</div></div></li></ul>
      </main></body></html>`

    it('reads skills, experience and work format from the page markup when the API refuses', async () => {
      const { fetch } = makeFetch((url) => (url.startsWith('https://api.hh.ru/') ? json({ errors: [{ type: 'forbidden' }] }, 403) : html(HH_PAGE)))
      const vacancy = await fetchVacancy('https://hh.ru/vacancy/138853060', { fetch, lookup: makeLookup().lookup })
      expect(vacancy).toEqual({
        url: 'https://hh.ru/vacancy/138853060',
        site: 'hh.ru',
        title: 'Инженер по автоматизированному тестированию',
        company: 'Тест Лаб',
        location: 'Москва',
        text: LONG_DESCRIPTION,
        keySkills: ['Автоматизированное тестирование', 'Python', 'CI/CD & Docker'],
        experience: '1–3 года',
        schedule: 'Полная занятость, удалённо или гибрид',
      })
    })

    it('ignores hh.ru markup conventions on other sites', async () => {
      const { fetch } = makeFetch(() => html(HH_PAGE))
      const vacancy = await fetchVacancy('https://jobs.example/vacancy/138853060', { fetch, lookup: makeLookup().lookup })
      expect(vacancy.keySkills).toEqual([])
      expect(vacancy.experience).toBe('')
      expect(vacancy.schedule).toBe('Полная занятость')
    })

    it('falls back when the API answers 200 with something that is not a vacancy', async () => {
      const { fetch, calls } = makeFetch((url) =>
        url.startsWith('https://api.hh.ru/') ? html('<html><body>captcha</body></html>') : html(jobPostingPage(POSTING)),
      )
      const vacancy = await fetchVacancy('https://hh.ru/vacancy/1', { fetch, lookup: makeLookup().lookup })
      expect(calls).toHaveLength(2)
      expect(vacancy.title).toBe('Backend-разработчик')
    })

    it('reports not_found when both the API and the page say 404', async () => {
      const { fetch, calls } = makeFetch(() => json({ errors: [{ type: 'not_found' }] }, 404))
      expect(await codeOfAsync(fetchVacancy('https://hh.ru/vacancy/1', { fetch, lookup: makeLookup().lookup }))).toBe('not_found')
      expect(calls).toHaveLength(2)
    })

    it('does not use the API for other sites that have /vacancy/<id> paths', async () => {
      const { fetch, calls } = makeFetch(() => html(jobPostingPage(POSTING)))
      await fetchVacancy('https://jobs.example/vacancy/123', { fetch, lookup: makeLookup().lookup })
      expect(calls.map((c) => c.url)).toEqual(['https://jobs.example/vacancy/123'])
    })
  })
})

/* ---------- HTTP wiring ---------- */

interface FakeResponse {
  statusCode: number
  headers: Record<string, string>
  body: string
  json: () => { error?: string; code?: string } & Record<string, unknown>
}

function callMiddleware(
  request: { url?: string; method?: string },
  deps: Parameters<typeof vacancyMiddleware>[0] = {},
  warn: (message: string) => void = () => {},
) {
  return new Promise<{ nexted: boolean; res: FakeResponse }>((resolve) => {
    const res: FakeResponse & { setHeader: (k: string, v: string) => void; end: (body?: string) => void } = {
      statusCode: 200,
      headers: {},
      body: '',
      json: () => JSON.parse(res.body),
      setHeader(key, value) {
        res.headers[key.toLowerCase()] = String(value)
      },
      end(body = '') {
        res.body = body
        resolve({ nexted: false, res })
      },
    }
    const handler = vacancyMiddleware(deps, warn)
    handler(request as never, res as never, () => resolve({ nexted: true, res }))
  })
}

describe('vacancyMiddleware', () => {
  const okDeps = () => ({ fetch: makeFetch(() => html(jobPostingPage(POSTING))).fetch, lookup: makeLookup().lookup })

  it.each(['/', '/api/vacancies', '/api/vacancy/extra', '/api/other?url=x', '/src/main.tsx'])('passes %s on to the next handler', async (url) => {
    const { nexted } = await callMiddleware({ url, method: 'GET' }, okDeps())
    expect(nexted).toBe(true)
  })

  it('answers 200 with the vacancy as JSON and the safety headers', async () => {
    const target = encodeURIComponent('https://jobs.example/v/1?a=1&b=2')
    const { nexted, res } = await callMiddleware({ url: `/api/vacancy?url=${target}`, method: 'GET' }, okDeps())
    expect(nexted).toBe(false)
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
    expect(res.json()).toMatchObject({ url: 'https://jobs.example/v/1?a=1&b=2', site: 'jobs.example', title: 'Backend-разработчик' })
    expect(Object.keys(res.json()).sort()).toEqual(
      ['company', 'experience', 'keySkills', 'location', 'schedule', 'site', 'text', 'title', 'url'].sort(),
    )
  })

  it.each(['POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS'])('answers 405 to %s', async (method) => {
    const deps = okDeps()
    const { res } = await callMiddleware({ url: '/api/vacancy?url=https%3A%2F%2Fjobs.example%2F', method }, deps)
    expect(res.statusCode).toBe(405)
    expect(res.headers.allow).toBe('GET')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.json().code).toBe('method_not_allowed')
  })

  it.each([
    ['/api/vacancy', 400, 'bad_url'],
    ['/api/vacancy?url=', 400, 'bad_url'],
    ['/api/vacancy?url=ftp%3A%2F%2Fexample.com', 400, 'bad_url'],
    ['/api/vacancy?url=http%3A%2F%2F127.0.0.1%3A5173%2F', 403, 'blocked'],
    ['/api/vacancy?url=http%3A%2F%2Flocalhost%2F', 403, 'blocked'],
  ])('answers %s with %i %s', async (url, status, code) => {
    const { res } = await callMiddleware({ url, method: 'GET' }, okDeps())
    expect(res.statusCode).toBe(status)
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.json().code).toBe(code)
    expect(res.json().error).toMatch(/[а-яё]/i)
    expect(Object.keys(res.json()).sort()).toEqual(['code', 'error'])
  })

  it.each([
    [404, 'not_found', 404],
    [410, 'not_found', 404],
    [500, 'upstream', 502],
    [403, 'upstream', 502],
  ])('maps upstream %i to %s (%i)', async (upstream, code, status) => {
    const deps = { fetch: makeFetch(() => html('<p>UPSTREAM-BODY</p>', upstream)).fetch, lookup: makeLookup().lookup }
    const { res } = await callMiddleware({ url: '/api/vacancy?url=https%3A%2F%2Fjobs.example%2Fv%2F1', method: 'GET' }, deps)
    expect(res.statusCode).toBe(status)
    expect(res.json().code).toBe(code)
    expect(res.body).not.toContain('UPSTREAM-BODY')
  })

  it('answers 422, 413 and 504 for unsupported, oversized and slow pages', async () => {
    const run = (deps: Parameters<typeof vacancyMiddleware>[0]) =>
      callMiddleware({ url: '/api/vacancy?url=https%3A%2F%2Fjobs.example%2Fv%2F1', method: 'GET' }, deps)
    const lookup = makeLookup().lookup

    const unsupported = await run({ fetch: makeFetch(() => html('<p>мало</p>')).fetch, lookup })
    expect([unsupported.res.statusCode, unsupported.res.json().code]).toEqual([422, 'unsupported'])

    const big = () => new Response('x', { headers: { 'content-type': 'text/html', 'content-length': '9999999' } })
    const tooLarge = await run({ fetch: makeFetch(big).fetch, lookup })
    expect([tooLarge.res.statusCode, tooLarge.res.json().code]).toEqual([413, 'too_large'])

    const slow = await run({ fetch: makeFetch(() => new Promise<Response>(() => {})).fetch, lookup, timeoutMs: 30 })
    expect([slow.res.statusCode, slow.res.json().code]).toEqual([504, 'timeout'])
  })

  it('warns in one short line that names the host but not the path or query', async () => {
    const warnings: string[] = []
    const deps = { fetch: makeFetch(() => html('nope', 500)).fetch, lookup: makeLookup().lookup }
    const target = encodeURIComponent('https://jobs.example/v/1?token=SECRET-TOKEN')
    await callMiddleware({ url: `/api/vacancy?url=${target}`, method: 'GET' }, deps, (m) => warnings.push(m))
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('upstream')
    expect(warnings[0]).toContain('jobs.example')
    expect(warnings[0]).not.toContain('SECRET-TOKEN')
    expect(warnings[0]).not.toContain('/v/1')
    expect(warnings[0]).not.toContain('\n')
  })
})

describe('jobFetchPlugin', () => {
  it.each(['configureServer', 'configurePreviewServer'] as const)('serves /api/vacancy from %s', async (hook) => {
    const handlers: Array<(req: unknown, res: unknown, next: () => void) => void> = []
    const warnings: string[] = []
    const server = {
      middlewares: { use: (handler: (typeof handlers)[number]) => handlers.push(handler) },
      config: { logger: { warn: (message: string) => warnings.push(message) } },
    }
    const register = jobFetchPlugin()[hook] as unknown as (server: unknown) => void
    register(server)
    expect(handlers).toHaveLength(1)

    const answer = await new Promise<{ status: number; body: string }>((resolve) => {
      const res = {
        statusCode: 200,
        setHeader() {},
        end(body: string) {
          resolve({ status: res.statusCode, body })
        },
      }
      handlers[0]({ url: '/api/vacancy?url=http%3A%2F%2F127.0.0.1%2F', method: 'GET' }, res, () => resolve({ status: -1, body: '' }))
    })
    expect(answer.status).toBe(403)
    expect(JSON.parse(answer.body).code).toBe('blocked')
    expect(warnings).toHaveLength(1)
  })
})
