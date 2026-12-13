/**
 * Synthetic demo data. Every person, resume and letter here is invented.
 * Scores are produced by the same analyzer the candidate page uses, so the
 * HR view and the candidate view always agree.
 */
import { analyzeResume } from '../lib/analyzer'
import type { Application, ApplicationStatus, Check, PoolCandidate, User, Vacancy, VacancyDraft } from '../types'
import { DEMO_VACANCIES, sk } from './vacancies'

interface Job {
  from: string
  to: string
  company: string
  role: string
  lines: string[]
}

interface Profile {
  id: string
  name: string
  email: string
  phone?: string
  vacancyId: string
  headline: string
  skills: string[]
  jobs: Job[]
  education?: string
  courses?: string
  letter: string
  status: ApplicationStatus
  daysAgo: number
  notes?: string
}

function buildResume(p: Profile): string {
  const lines: string[] = [p.name, p.headline]
  const contacts = [p.email, p.phone].filter(Boolean).join(' · ')
  if (contacts) lines.push(contacts)
  lines.push('', 'Skills', p.skills.join(', '))
  if (p.jobs.length) {
    lines.push('', 'Work experience')
    for (const j of p.jobs) {
      lines.push(`${j.from} — ${j.to}  ${j.company}, ${j.role}`)
      for (const l of j.lines) lines.push(`— ${l}`)
    }
  }
  if (p.education || p.courses) {
    lines.push('', 'Education')
    if (p.education) lines.push(p.education)
    if (p.courses) lines.push(p.courses)
  }
  return lines.join('\n')
}

const PROFILES: Profile[] = [
  {
    id: 'a-01',
    name: 'Anna Hakobyan',
    email: 'a.hakobyan@example.am',
    phone: '+374 91 345 678',
    vacancyId: 'v-frontend',
    headline: 'Frontend Developer',
    skills: ['JavaScript', 'TypeScript', 'React', 'Redux Toolkit', 'HTML', 'CSS', 'SCSS', 'Git', 'REST API', 'Vitest', 'Vite'],
    jobs: [
      {
        from: '03.2022', to: 'present', company: 'Digital Solutions LLC, Yerevan', role: 'Frontend Developer',
        lines: [
          'Moved the customer account from JavaScript to TypeScript and React, reduced production errors by 35%',
          'Built a component library used by three product teams',
          'Covered critical flows with Vitest and Testing Library tests',
        ],
      },
      {
        from: '07.2020', to: '02.2022', company: 'Pixel Web Studio, Yerevan', role: 'Junior Layout Developer',
        lines: ['Responsive landing pages with HTML and SCSS', 'REST API integration, working with Git'],
      },
    ],
    education: 'Bachelor of Software Engineering, National Polytechnic University of Armenia, 2020',
    letter:
      'Hello! I am interested in the Frontend Developer vacancy in the hiring platform team: building a clear interface for candidates is close to my heart. For the last three years I have been writing React and TypeScript, led the migration of a large account to typed code and built a component library. I would be glad to discuss how I can help your design system.',
    status: 'invited',
    daysAgo: 1,
    notes: 'Strong portfolio, schedule a technical interview on Thursday.',
  },
  {
    id: 'a-02',
    name: 'Davit Grigoryan',
    email: 'd.grigoryan@example.am',
    vacancyId: 'v-frontend',
    headline: 'JavaScript Developer',
    skills: ['JavaScript', 'React', 'HTML', 'CSS', 'jQuery'],
    jobs: [
      {
        from: '09.2023', to: 'present', company: 'Freelance', role: 'Web Developer',
        lines: ['Maintaining an online store on React', 'Building new pages from mockups'],
      },
    ],
    courses: 'Frontend Developer course, Armenian Code Academy, 2023',
    letter: 'Good afternoon, please consider my application.',
    status: 'new',
    daysAgo: 0,
  },
  {
    id: 'a-03',
    name: 'Lilit Sargsyan',
    email: 'lilit.sargsyan@example.am',
    phone: '+374 77 220 114',
    vacancyId: 'v-frontend',
    headline: 'Senior Frontend Engineer',
    skills: ['TypeScript', 'JavaScript', 'React', 'Next.js', 'Zustand', 'HTML', 'CSS', 'Git', 'REST', 'Jest', 'Webpack'],
    jobs: [
      {
        from: '01.2021', to: 'present', company: 'Atlas Fintech, Yerevan', role: 'Lead Frontend Developer',
        lines: [
          'Led the move to Next.js, cut first render time by 48%',
          'Introduced code review and shared ESLint rules for 12 developers',
        ],
      },
      {
        from: '06.2018', to: '12.2020', company: 'North Wind Agency, Gyumri', role: 'Frontend Developer',
        lines: ['React SPAs for 20+ clients', 'Webpack build setup'],
      },
    ],
    education: 'Master of Applied Informatics, Yerevan State University, 2018',
    letter:
      'Hello! I am applying for the Frontend Developer vacancy. I have six years of commercial experience with React and TypeScript, and for the last years I have been responsible for frontend architecture and performance. I would like to work on an HR product: such interfaces are hard because of large tables and filters, and I love exactly these tasks.',
    status: 'review',
    daysAgo: 2,
  },
  {
    id: 'a-04',
    name: 'Aram Petrosyan',
    email: 'aram.petrosyan@example.am',
    phone: '+374 93 118 901',
    vacancyId: 'v-backend',
    headline: 'Python Developer',
    skills: ['Python', 'Django', 'DRF', 'FastAPI', 'PostgreSQL', 'Redis', 'Celery', 'Docker', 'GitLab CI', 'Git'],
    jobs: [
      {
        from: '02.2021', to: 'present', company: 'DocScan LLC, Yerevan', role: 'Backend Developer',
        lines: [
          'Designed the REST API of a document recognition service on FastAPI, up to 300 requests per second',
          'Moved heavy jobs to Celery queues, reduced API response time 3x',
        ],
      },
      {
        from: '09.2019', to: '01.2021', company: 'Logist Startup', role: 'Python Developer',
        lines: ['Backend on Django and PostgreSQL', 'Containerised services with Docker'],
      },
    ],
    education: 'Bachelor of Applied Mathematics and Informatics, Yerevan State University, 2019',
    letter:
      'Good afternoon! The Python Backend Developer vacancy in the resume analysis service caught my attention: for the last three years I have been processing documents with FastAPI and Django on PostgreSQL. I am ready to tell you how we scaled recognition and built queues on Celery.',
    status: 'review',
    daysAgo: 3,
  },
  {
    id: 'a-05',
    name: 'Mariam Avetisyan',
    email: 'm.avetisyan@example.am',
    vacancyId: 'v-backend',
    headline: 'Junior Python developer',
    skills: ['Python', 'Flask', 'SQLite', 'Git'],
    jobs: [
      {
        from: '06.2025', to: 'present', company: 'Alpha Soft LLC', role: 'Intern Developer',
        lines: ['Wrote internal automation scripts in Python'],
      },
    ],
    education: 'Bachelor, Russian-Armenian University, 2025',
    letter: '',
    status: 'new',
    daysAgo: 1,
  },
  {
    id: 'a-06',
    name: 'Artur Harutyunyan',
    email: 'a.harutyunyan@example.am',
    phone: '+374 98 777 123',
    vacancyId: 'v-qa',
    headline: 'QA Tester',
    skills: ['Test cases', 'Checklists', 'Bug reports', 'Jira', 'SQL', 'Postman', 'Chrome DevTools', 'Python', 'Playwright'],
    jobs: [
      {
        from: '10.2024', to: 'present', company: 'Online Cashbox LLC, Vanadzor', role: 'Junior QA',
        lines: ['Wrote more than 400 test cases for the web account', 'Found and filed 150+ bug reports in Jira'],
      },
    ],
    courses: 'QA Engineer course, Armenian Code Academy, 2024',
    letter:
      'Hello! I want to grow as a QA Engineer in your product quality team. For a year I have been testing a web account: writing test cases, checking APIs in Postman, and I have started automation with Python and Playwright.',
    status: 'invited',
    daysAgo: 4,
  },
  {
    id: 'a-07',
    name: 'Ani Mkrtchyan',
    email: 'ani.mkrtchyan@example.am',
    vacancyId: 'v-qa',
    headline: 'Beginner tester',
    skills: ['Testing', 'Excel'],
    jobs: [],
    letter: 'I want to work in IT.',
    status: 'rejected',
    daysAgo: 6,
    notes: 'No basic skills yet, offer an internship in spring.',
  },
  {
    id: 'a-08',
    name: 'Narek Vardanyan',
    email: 'n.vardanyan@example.am',
    phone: '+374 94 400 556',
    vacancyId: 'v-analyst',
    headline: 'Data Analyst',
    skills: ['SQL', 'Python', 'Pandas', 'NumPy', 'A/B tests', 'statistics', 'Power BI', 'ClickHouse', 'Airflow'],
    jobs: [
      {
        from: '04.2021', to: 'present', company: 'Basket Marketplace, Yerevan', role: 'Data Analyst',
        lines: [
          'Built sales funnel dashboards in Power BI for 6 departments',
          'Ran 30+ A/B tests, one of them increased cart conversion by 7%',
        ],
      },
    ],
    education: 'Master of Data Science, American University of Armenia, 2021',
    letter:
      'Hello! I am applying for the Data Analyst vacancy in HR Analytics. I would like to apply my experience with funnels and A/B tests to hiring: SQL, Python and Pandas are my everyday tools.',
    status: 'new',
    daysAgo: 0,
  },
  {
    id: 'a-09',
    name: 'Kristine Ghazaryan',
    email: 'k.ghazaryan@example.am',
    vacancyId: 'v-analyst',
    headline: 'Marketing Analyst',
    skills: ['Excel', 'SQL', 'Google Analytics', 'Tableau'],
    jobs: [
      {
        from: '09.2022', to: 'present', company: 'Mediaplan Agency', role: 'Analyst',
        lines: ['Reports on advertising campaigns', 'Visualisation in Tableau'],
      },
    ],
    education: 'Bachelor of Marketing, Armenian State University of Economics, 2022',
    letter: 'Good afternoon! I am considering the Data Analyst position and have experience with SQL and Tableau.',
    status: 'review',
    daysAgo: 5,
  },
  {
    id: 'a-10',
    name: 'Mane Karapetyan',
    email: 'm.karapetyan@example.am',
    phone: '+374 55 901 234',
    vacancyId: 'v-designer',
    headline: 'Product Designer',
    skills: ['Figma', 'prototyping', 'UX research', 'user interviews', 'design system', 'responsive design', 'WCAG'],
    jobs: [
      {
        from: '05.2021', to: 'present', company: 'Learn EdTech, Yerevan', role: 'UX/UI Designer',
        lines: [
          'Built a design system of 120 components in Figma',
          'Ran 40 user interviews, the onboarding redesign increased activation by 18%',
        ],
      },
    ],
    education: 'Graphic Design, Yerevan State Academy of Fine Arts, 2020',
    letter:
      'Hello! The UX/UI Designer vacancy in your team matches what I do: research, prototyping and the design system. I would especially like to design a clear flow for candidates.',
    status: 'new',
    daysAgo: 1,
  },
  {
    id: 'a-11',
    name: 'Tigran Manukyan',
    email: 't.manukyan@example.am',
    phone: '+374 99 600 708',
    vacancyId: 'v-devops',
    headline: 'DevOps Engineer',
    skills: ['Linux', 'Docker', 'Kubernetes', 'GitLab CI', 'Terraform', 'Ansible', 'Prometheus', 'Grafana', 'AWS', 'Bash'],
    jobs: [
      {
        from: '03.2019', to: 'present', company: 'Stratus Cloud, Yerevan', role: 'DevOps Engineer',
        lines: [
          'Moved 40 services to Kubernetes, cut release time from 2 hours to 15 minutes',
          'Described the infrastructure in Terraform, set up Prometheus and Grafana monitoring',
        ],
      },
      {
        from: '08.2016', to: '02.2019', company: 'Vostok Bank', role: 'Linux System Administrator',
        lines: ['Administered 200+ servers', 'Automation with Ansible and Bash'],
      },
    ],
    education: 'Information Security, National Polytechnic University of Armenia, 2016',
    letter:
      'Good afternoon! I am applying for the DevOps Engineer position. I have worked with Linux infrastructure for eight years, the last five with Kubernetes and Terraform. I would like to support ML inference: we had a similar project with GPU nodes.',
    status: 'invited',
    daysAgo: 2,
  },
  {
    id: 'a-12',
    name: 'Gor Simonyan',
    email: 'g.simonyan@example.am',
    vacancyId: 'v-devops',
    headline: 'System Administrator',
    skills: ['Linux', 'Docker', 'Bash', 'Zabbix'],
    jobs: [
      {
        from: '01.2023', to: 'present', company: 'TechnoService LLC', role: 'System Administrator',
        lines: ['Office infrastructure support', 'Deploying services in Docker'],
      },
    ],
    letter: '',
    status: 'new',
    daysAgo: 3,
  },
  {
    id: 'a-13',
    name: 'Sona Poghosyan',
    email: 's.poghosyan@example.am',
    phone: '+374 91 345 001',
    vacancyId: 'v-frontend',
    headline: 'Frontend Developer',
    skills: ['JavaScript', 'TypeScript', 'React', 'HTML', 'CSS', 'Git'],
    jobs: [
      {
        from: '02.2024', to: 'present', company: 'City Services LLC, Yerevan', role: 'Frontend Developer',
        lines: ['Building service booking forms with React and TypeScript', 'Fixed 60+ WCAG accessibility issues'],
      },
    ],
    education: 'Bachelor, Yerevan State University, 2023',
    letter:
      'Hello! I would like to join the hiring platform team as a Frontend Developer. I have worked with React and TypeScript for almost two years and done a lot of work on forms and accessibility.',
    status: 'new',
    daysAgo: 0,
  },
]

const DAY = 24 * 60 * 60 * 1000

export function buildDemoApplications(vacancies: Vacancy[] = DEMO_VACANCIES, now = new Date()): Application[] {
  return PROFILES.flatMap((p) => {
    const vacancy = vacancies.find((v) => v.id === p.vacancyId)
    if (!vacancy) return []
    const resumeText = buildResume(p)
    const submitted = new Date(now.getTime() - p.daysAgo * DAY - (p.id.charCodeAt(3) % 9) * 60 * 60 * 1000)
    return [
      {
        id: p.id,
        vacancyId: p.vacancyId,
        name: p.name,
        email: p.email,
        resumeFileName: `${p.name.split(' ').pop()}_resume.pdf`,
        resumeText,
        coverLetter: p.letter,
        analysis: analyzeResume(vacancy, resumeText, p.letter, now),
        status: p.status,
        submittedAt: submitted.toISOString(),
        notes: p.notes ?? '',
        demo: true,
      },
    ]
  })
}

export function buildDemoUsers(apps: Application[]): User[] {
  const staff: User[] = [
    { id: 'u-hr-1', name: 'Irina Hovhannisyan', email: 'hr.hovhannisyan@example.am', role: 'hr', status: 'approved', createdAt: '2026-10-01T09:00:00.000Z', active: true },
    { id: 'u-hr-2', name: 'Armen Gevorgyan', email: 'hr.gevorgyan@example.am', role: 'hr', status: 'approved', createdAt: '2026-10-14T09:00:00.000Z', active: true },
    { id: 'u-admin', name: 'Administrator', email: 'admin@example.am', role: 'admin', status: 'approved', createdAt: '2026-09-20T09:00:00.000Z', active: true },
  ]
  const candidates: User[] = apps.map((a) => ({
    id: `u-${a.id}`,
    name: a.name,
    email: a.email,
    role: 'candidate',
    status: a.status !== 'rejected' ? 'approved' : 'banned',
    createdAt: a.submittedAt,
    active: a.status !== 'rejected',
  }))
  return [...staff, ...candidates]
}

/** Demo talent base: the synthetic applicants, as if each had agreed to be found by recruiters. */
export function buildDemoPool(apps: Application[], vacancies: Vacancy[] = DEMO_VACANCIES): PoolCandidate[] {
  return apps.map((a) => ({
    id: `p-${a.id}`,
    name: a.name,
    email: a.email,
    resumeFileName: a.resumeFileName,
    resumeText: a.resumeText,
    addedAt: a.submittedAt,
    lastTitle: vacancies.find((v) => v.id === a.vacancyId)?.title ?? 'Vacancy',
    lastScore: a.analysis.score,
    demo: true,
  }))
}

/** Vacancies people checked their resumes against although the catalogue does not have them. */
const OUTSIDE_REQUESTS: Array<{ draft: VacancyDraft; runs: Array<{ daysAgo: number; score: number; url?: string }> }> = [
  {
    draft: {
      title: '1C Developer',
      category: 'Backend',
      level: 'Middle',
      team: '—',
      location: 'Yerevan',
      format: 'Офис',
      summary: 'Customising 1C:ERP and 1C:Payroll configurations, integrations with external systems.',
      requiredSkills: [sk('1C', '1с', '1с:предприятие'), sk('SQL'), sk('1C:ERP', 'erp'), sk('Integrations', 'http services', 'data exchange')],
      niceSkills: [sk('1C:Payroll', 'зуп'), sk('Git')],
      minYears: 2,
      requiresHigherEducation: false,
    },
    runs: [
      { daysAgo: 1, score: 58, url: 'https://staff.am/en/jobs/000000001' },
      { daysAgo: 2, score: 71, url: 'https://staff.am/en/jobs/000000001' },
      { daysAgo: 5, score: 44 },
      { daysAgo: 9, score: 63, url: 'https://staff.am/en/jobs/000000002' },
    ],
  },
  {
    draft: {
      title: 'Rust Developer',
      category: 'Backend',
      level: 'Senior',
      team: '—',
      location: 'Yerevan',
      format: 'Удалённо',
      summary: 'High-load network services in Rust, async runtime, profiling.',
      requiredSkills: [sk('Rust'), sk('Tokio'), sk('PostgreSQL', 'postgres'), sk('Linux'), sk('Git')],
      niceSkills: [sk('Kafka'), sk('gRPC')],
      minYears: 4,
      requiresHigherEducation: false,
    },
    runs: [
      { daysAgo: 3, score: 39, url: 'https://www.linkedin.com/jobs/view/0000000001' },
      { daysAgo: 6, score: 52, url: 'https://www.linkedin.com/jobs/view/0000000001' },
    ],
  },
  {
    draft: {
      title: 'Unity Developer',
      category: 'Другое',
      level: 'Middle',
      team: '—',
      location: 'Gyumri',
      format: 'Гибрид',
      summary: 'Mobile games in Unity: game logic, UI, device optimisation.',
      requiredSkills: [sk('Unity', 'unity3d'), sk('C#', 'csharp'), sk('OOP', 'ооп'), sk('Git')],
      niceSkills: [sk('Shaders', 'shader', 'hlsl'), sk('Zenject')],
      minYears: 2,
      requiresHigherEducation: false,
    },
    runs: [
      { daysAgo: 4, score: 47 },
      { daysAgo: 11, score: 66, url: 'https://job.am/en/job/000000003' },
    ],
  },
  {
    draft: {
      title: 'Technical Writer',
      category: 'Другое',
      level: 'Middle',
      team: '—',
      location: 'Vanadzor',
      format: 'Удалённо',
      summary: 'Developer documentation: API guides, release notes, knowledge base.',
      requiredSkills: [sk('Markdown'), sk('REST API', 'rest'), sk('Git'), sk('English', 'английский')],
      niceSkills: [sk('OpenAPI', 'swagger'), sk('Confluence')],
      minYears: 1,
      requiresHigherEducation: true,
    },
    runs: [{ daysAgo: 7, score: 74 }],
  },
]

/** How often each of the first catalogue vacancies was checked in the demo fortnight. */
const DEMO_POPULARITY = [9, 6, 4, 5, 3, 2, 5, 4, 3, 2, 1, 2, 1, 1, 2, 1, 0, 1, 1, 0]

/** Synthetic usage history for the admin statistics. Deterministic: same input, same output. */
export function buildDemoChecks(vacancies: Vacancy[] = DEMO_VACANCIES, now = new Date()): Check[] {
  const checks: Check[] = []
  vacancies.forEach((v, i) => {
    const runs = DEMO_POPULARITY[i] ?? 1
    for (let k = 0; k < runs; k++) {
      const daysAgo = (i * 3 + k * 5) % 14
      const at = new Date(now.getTime() - daysAgo * DAY - ((i * 7 + k * 3) % 11) * 60 * 60 * 1000)
      checks.push({
        id: `c-${v.id}-${k}`,
        at: at.toISOString(),
        source: 'catalog',
        vacancyId: v.id,
        title: v.title,
        category: v.category,
        score: 38 + ((i * 17 + k * 23) % 58),
        submitted: (i + k) % 3 === 0,
        demo: true,
      })
    }
  })
  OUTSIDE_REQUESTS.forEach(({ draft, runs }, i) => {
    runs.forEach((run, k) => {
      const at = new Date(now.getTime() - run.daysAgo * DAY - ((i * 5 + k * 2) % 9) * 60 * 60 * 1000)
      checks.push({
        id: `c-out-${i}-${k}`,
        at: at.toISOString(),
        source: run.url ? 'url' : 'text',
        vacancyId: null,
        title: draft.title,
        category: draft.category,
        score: run.score,
        submitted: false,
        url: run.url,
        draft,
        demo: true,
      })
    })
  })
  return checks.sort((a, b) => b.at.localeCompare(a.at))
}

/** Ready-made resume for the "fill with an example" button on the candidate page. */
export const SAMPLE_RESUME = `Hayk Melkonyan
Frontend Developer
hayk.melkonyan@example.am · +374 91 123 456

Skills
JavaScript, React, HTML, CSS, Git

Work experience
09.2023 — present  Internet Solutions LLC, Frontend Developer
— Built catalogue pages with React
— Made responsive templates from Figma mockups

Education
Bachelor of Computer Science, National Polytechnic University of Armenia, 2023`

export const SAMPLE_LETTER =
  'Hello! I am interested in your vacancy. I am a frontend developer and I want to grow in a product team.'
