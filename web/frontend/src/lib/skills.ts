/**
 * Skill dictionary: turns free text (a vacancy description, a list of key
 * skills) into the structured `Skill` records the analyzer scores against.
 */
import type { Category, Skill } from '../types'
import { MAX_TEXT_CHARS } from './analyzer'

/** Builds a skill; the display name is always searched as well. */
export const sk = (name: string, ...aliases: string[]): Skill => ({
  name,
  aliases: Array.from(new Set([name.toLowerCase(), ...aliases.map((a) => a.toLowerCase())])),
})

export interface SkillEntry {
  name: string
  aliases: string[]
  category?: Category
}

const d = (category: Category | null, name: string, ...aliases: string[]): SkillEntry =>
  category ? { ...sk(name, ...aliases), category } : sk(name, ...aliases)

const FE = 'Frontend'
const BE = 'Backend'
const MOB = 'Mobile'
const DATA = 'Data и ML'
const QA = 'QA'
const OPS = 'DevOps'
const DES = 'Дизайн'
const AN = 'Аналитика'
const MGMT = 'Менеджмент'
const OTHER = 'Другое'

/**
 * Aliases are lower-case and unique across entries. Russian phrases list
 * their common word forms because matching is by whole words. A few entries
 * (Go, C, R, REST, Express, Compose) have spellings that are also ordinary
 * words: see CONTEXT_RULES below.
 */
export const SKILL_DICT: SkillEntry[] = [
  // ---- languages
  d(FE, 'JavaScript', 'js', 'es6', 'es2015', 'ecmascript', 'джаваскрипт'),
  d(FE, 'TypeScript', 'ts', 'тайпскрипт'),
  d(BE, 'Python', 'python3', 'python 3', 'питон', 'пайтон'),
  d(BE, 'Java', 'java 8', 'java 11', 'java 17', 'java 21', 'java8', 'java11', 'java17', 'java core', 'java se', 'джава'),
  d(BE, 'C#', 'с#', 'csharp', 'c sharp', 'си шарп', 'си-шарп'),
  d(BE, 'C++', 'с++', 'cpp', 'c++11', 'c++14', 'c++17', 'c++20', 'c++23'),
  // no bare «c»: it would also match «c++» and «c#» in a resume
  { name: 'C', aliases: ['c/c++', 'язык c', 'язык си', 'ansi c', 'c99', 'c11'], category: OTHER },
  d(BE, 'Go', 'golang', 'go lang'),
  d(BE, 'Rust'),
  d(BE, 'PHP', 'php7', 'php8', 'php 7', 'php 8', 'пхп'),
  d(MOB, 'Kotlin', 'котлин'),
  d(MOB, 'Swift'),
  d(MOB, 'Objective-C', 'objc', 'obj-c'),
  d(MOB, 'Dart'),
  d(BE, 'Ruby'),
  d(BE, 'Ruby on Rails', 'rails', 'ror'),
  d(BE, 'Scala'),
  d(BE, '1С', '1c', '1с:предприятие', '1c:предприятие', '1с предприятие', '1c:enterprise'),
  // no bare «r»
  { name: 'R', aliases: ['язык r', 'rstudio', 'r studio', 'tidyverse', 'ggplot2', 'dplyr'], category: DATA },
  d(null, 'SQL'),
  d(OPS, 'Bash', 'shell'),
  d(OPS, 'PowerShell'),
  d(BE, 'Delphi'),
  d(BE, 'Perl'),
  d(BE, 'Elixir', 'erlang'),
  d(DATA, 'MATLAB'),
  d(AN, 'VBA'),

  // ---- frontend
  d(FE, 'React', 'react.js', 'reactjs', 'реакт'),
  d(FE, 'Vue', 'vue.js', 'vuejs', 'vue 3', 'vue3', 'vue 2', 'vue2'),
  d(FE, 'Vuex', 'pinia'),
  d(FE, 'Angular', 'angularjs', 'ангуляр'),
  d(FE, 'Svelte', 'sveltekit'),
  d(FE, 'Next.js', 'nextjs', 'next js'),
  d(FE, 'Nuxt', 'nuxt.js', 'nuxtjs', 'nuxt 3'),
  d(FE, 'Redux', 'redux toolkit', 'rtk', 'redux-saga', 'redux saga', 'redux-thunk'),
  d(FE, 'MobX'),
  d(FE, 'Zustand'),
  d(FE, 'RxJS'),
  d(FE, 'HTML', 'html5'),
  d(FE, 'CSS', 'css3', 'scss', 'sass'),
  d(FE, 'Tailwind CSS', 'tailwind', 'tailwindcss'),
  d(FE, 'Bootstrap'),
  d(FE, 'Material UI', 'mui', 'material-ui'),
  d(FE, 'Webpack', 'вебпак'),
  d(FE, 'Vite'),
  d(FE, 'jQuery'),
  d(FE, 'Вёрстка', 'верстка', 'верстки', 'верстку', 'адаптивная верстка', 'адаптивной верстки', 'кроссбраузерная верстка', 'кроссбраузерной верстки'),
  d(FE, 'БЭМ', 'bem'),
  d(FE, 'Storybook'),
  d(FE, 'Jest'),
  d(FE, 'Vitest'),
  d(FE, 'Testing Library', 'react testing library'),
  d(FE, 'Доступность (a11y)', 'accessibility', 'wcag', 'a11y', 'веб-доступность', 'доступность интерфейсов'),
  d(FE, 'WebGL', 'three.js', 'threejs'),

  // ---- backend
  d(BE, '.NET', 'dotnet', '.net core', '.net framework', '.net 6', '.net 7', '.net 8', '.net 9', 'дотнет'),
  d(BE, 'ASP.NET Core', 'asp.net', 'asp.net mvc', 'asp.net web api', 'asp net core', 'aspnet'),
  d(BE, 'Entity Framework', 'entity framework core', 'ef core', 'efcore', 'ef6'),
  d(BE, 'LINQ'),
  d(BE, 'Dapper'),
  d(null, 'WPF', 'xaml', 'winforms', 'windows forms'),
  d(BE, 'Spring', 'spring boot', 'springboot', 'spring framework', 'spring mvc', 'spring data', 'spring security', 'spring cloud'),
  d(BE, 'Hibernate', 'jpa'),
  d(BE, 'Maven'),
  d(BE, 'Gradle'),
  d(BE, 'Django', 'drf', 'django rest framework', 'джанго'),
  d(BE, 'FastAPI', 'fast api'),
  d(BE, 'Flask'),
  d(BE, 'Celery'),
  d(BE, 'SQLAlchemy', 'alembic'),
  d(BE, 'asyncio', 'aiohttp'),
  d(BE, 'Node.js', 'nodejs', 'node js'),
  d(BE, 'Express.js', 'expressjs', 'express'),
  d(BE, 'NestJS', 'nest.js', 'nest js'),
  d(BE, 'Laravel'),
  d(BE, 'Symfony'),
  d(BE, 'Yii', 'yii2'),
  d(BE, 'Bitrix', 'битрикс', '1с-битрикс', '1c-битрикс', 'bitrix24', 'битрикс24'),
  d(BE, 'WordPress'),
  d(BE, 'gRPC', 'protobuf'),
  d(BE, 'REST API', 'rest', 'restful', 'rest-api', 'rest apis', 'restful api'),
  d(BE, 'GraphQL', 'apollo'),
  d(BE, 'SOAP'),
  d(BE, 'OpenAPI / Swagger', 'swagger', 'openapi', 'open api'),
  d(BE, 'WebSocket', 'websockets', 'веб-сокеты', 'вебсокеты', 'socket.io'),
  d(BE, 'Микросервисы', 'микросервисов', 'микросервисами', 'микросервисах', 'микросервисная архитектура', 'микросервисной архитектуры', 'микросервисную архитектуру', 'микросервисной архитектурой', 'microservices', 'microservice', 'microservice architecture', 'microservices architecture'),
  d(BE, 'OAuth', 'oauth2', 'oauth 2.0', 'jwt', 'openid connect', 'oidc', 'keycloak'),
  d(BE, 'Kafka', 'apache kafka', 'кафка'),
  d(BE, 'RabbitMQ', 'rabbit mq', 'rabbit'),
  d(BE, 'NATS'),
  d(BE, 'Многопоточность', 'многопоточности', 'многопоточное программирование', 'многопоточного программирования', 'multithreading', 'concurrency'),
  d(BE, 'Highload', 'high load', 'high-load', 'высоконагруженные системы', 'высоконагруженных систем', 'высоконагруженных сервисов', 'высоконагруженные сервисы'),
  d(BE, 'DDD', 'domain-driven design', 'domain driven design'),

  // ---- databases and data
  d(BE, 'PostgreSQL', 'postgres', 'postgre', 'psql', 'постгрес'),
  d(BE, 'MySQL', 'mariadb'),
  d(BE, 'MS SQL', 'mssql', 'ms sql server', 'sql server', 'microsoft sql server', 't-sql', 'tsql', 'transact-sql'),
  d(BE, 'Oracle', 'pl/sql', 'plsql', 'oracle db'),
  d(BE, 'SQLite'),
  d(BE, 'MongoDB', 'mongo', 'монго'),
  d(BE, 'Redis', 'редис'),
  d(BE, 'Cassandra'),
  d(BE, 'Elasticsearch', 'elastic', 'elastic search', 'elk', 'opensearch'),
  d(BE, 'NoSQL'),
  d(DATA, 'ClickHouse', 'кликхаус'),
  d(DATA, 'Greenplum'),
  d(DATA, 'Hive'),
  d(DATA, 'Airflow', 'apache airflow'),
  d(DATA, 'Spark', 'pyspark', 'apache spark'),
  d(DATA, 'Hadoop', 'hdfs'),
  d(DATA, 'dbt'),
  d(DATA, 'ETL', 'elt', 'etl-процессы', 'etl-процессов', 'etl-пайплайны', 'etl-пайплайнов'),
  d(DATA, 'DWH', 'data warehouse', 'data lake', 'хранилище данных', 'хранилища данных', 'хранилищ данных'),
  d(DATA, 'Pandas'),
  d(DATA, 'NumPy', 'scipy'),
  d(DATA, 'Matplotlib', 'seaborn', 'plotly'),
  d(DATA, 'scikit-learn', 'sklearn', 'scikit learn'),
  d(DATA, 'PyTorch', 'torch'),
  d(DATA, 'TensorFlow', 'keras'),
  d(DATA, 'Machine Learning', 'ml', 'машинное обучение', 'машинного обучения', 'машинным обучением', 'машинном обучении'),
  d(DATA, 'Deep Learning', 'глубокое обучение', 'глубокого обучения', 'нейронные сети', 'нейронных сетей', 'нейросети', 'нейросетей'),
  d(DATA, 'NLP', 'natural language processing', 'обработка естественного языка', 'обработки естественного языка'),
  d(DATA, 'Computer Vision', 'компьютерное зрение', 'компьютерного зрения', 'opencv'),
  d(DATA, 'LLM', 'large language models', 'langchain', 'rag', 'prompt engineering', 'hugging face', 'huggingface'),
  d(DATA, 'MLOps', 'mlflow', 'kubeflow'),
  d(DATA, 'Градиентный бустинг', 'градиентного бустинга', 'catboost', 'xgboost', 'lightgbm'),
  d(DATA, 'Jupyter', 'jupyter notebook'),
  d(DATA, 'Power BI', 'powerbi', 'dax'),
  d(DATA, 'Tableau'),
  d(DATA, 'DataLens', 'yandex datalens'),
  d(DATA, 'Superset', 'apache superset'),
  d(DATA, 'Metabase'),
  d(DATA, 'Qlik', 'qlikview', 'qlik sense'),
  d(AN, 'Excel', 'ms excel', 'эксель', 'сводные таблицы', 'google sheets'),
  d(DATA, 'A/B-тесты', 'a/b', 'a/b тесты', 'a/b-тестов', 'a/b тестов', 'a/b-тестирование', 'a/b тестирование', 'a/b-тестирования', 'a/b testing', 'a/b tests', 'a/b test', 'ab-тесты', 'ab тесты', 'ab testing', 'а/б-тесты', 'а/б тесты', 'аб-тесты'),
  d(DATA, 'Статистика', 'статистики', 'статистику', 'статистикой', 'математическая статистика', 'математической статистики', 'матстат', 'статистический анализ', 'статистического анализа', 'statistics', 'statistical analysis', 'теория вероятностей', 'теории вероятностей'),
  d(DATA, 'Визуализация данных', 'визуализации данных', 'визуализацию данных', 'data visualization', 'дашборды', 'дашбордов', 'dashboards'),
  d(AN, 'Продуктовая аналитика', 'продуктовой аналитики', 'продуктовую аналитику', 'product analytics', 'amplitude', 'mixpanel', 'appmetrica'),
  d(AN, 'Веб-аналитика', 'веб-аналитики', 'google analytics', 'яндекс.метрика', 'яндекс метрика', 'яндекс.метрики'),

  // ---- mobile
  d(MOB, 'iOS'),
  d(MOB, 'Android', 'android sdk', 'андроид'),
  d(MOB, 'SwiftUI', 'swift ui'),
  d(MOB, 'UIKit'),
  d(MOB, 'Jetpack Compose', 'jetpack', 'compose', 'compose multiplatform'),
  d(MOB, 'Flutter', 'флаттер'),
  d(MOB, 'React Native', 'react-native'),
  d(MOB, 'Kotlin Multiplatform', 'kmm', 'kmp'),
  d(MOB, 'Coroutines', 'kotlin coroutines', 'корутины', 'корутин', 'корутинами'),
  d(MOB, 'Retrofit', 'okhttp'),
  d(MOB, 'Dagger / Hilt', 'dagger', 'dagger 2', 'hilt', 'koin'),
  d(MOB, 'MVVM', 'mvi', 'viper'),
  d(MOB, 'Core Data', 'coredata', 'realm'),
  d(MOB, 'ReactiveX', 'rxswift', 'rxjava', 'rxkotlin'),
  d(MOB, 'Xcode'),
  d(MOB, 'Android Studio'),
  d(MOB, 'CocoaPods', 'spm', 'swift package manager'),
  d(MOB, 'Firebase'),
  d(MOB, 'Публикация в сторах', 'app store', 'google play', 'testflight'),
  d(MOB, 'Xamarin', 'maui', '.net maui'),

  // ---- QA
  d(QA, 'Тест-кейсы', 'тест-кейс', 'тест-кейсов', 'тест кейсы', 'тест кейсов', 'test cases', 'test case', 'тестовая документация', 'тестовой документации', 'тестовую документацию', 'чек-листы', 'чек-лист', 'чек-листов', 'тест-планы', 'тест-план', 'тест-планов'),
  d(QA, 'Баг-репорты', 'баг-репорт', 'баг-репортов', 'баг репорты', 'bug report', 'bug reports'),
  d(QA, 'Postman'),
  d(QA, 'API-тестирование', 'тестирование api', 'тестирования api', 'api testing', 'rest assured', 'rest-assured'),
  d(QA, 'Selenium', 'selenium webdriver', 'webdriver', 'selenide'),
  d(QA, 'Playwright'),
  d(QA, 'Cypress'),
  d(QA, 'pytest'),
  d(QA, 'JUnit', 'junit5', 'junit 5', 'testng'),
  d(QA, 'Appium'),
  d(QA, 'Allure'),
  d(QA, 'TestRail', 'test rail', 'zephyr', 'qase'),
  d(QA, 'Нагрузочное тестирование', 'нагрузочного тестирования', 'нагрузочные тесты', 'нагрузочных тестов', 'load testing', 'performance testing', 'jmeter', 'gatling', 'k6', 'locust'),
  d(QA, 'Автотесты', 'автотестов', 'автотестами', 'автоматизация тестирования', 'автоматизации тестирования', 'автоматизированное тестирование', 'автоматизированного тестирования', 'автоматизированные тесты', 'автоматизированных тестов', 'test automation', 'automation testing', 'automated testing', 'e2e', 'e2e-тесты', 'e2e-тестов'),
  d(QA, 'Ручное тестирование', 'ручного тестирования', 'manual testing', 'функциональное тестирование', 'функционального тестирования'),
  d(QA, 'Регрессионное тестирование', 'регрессионного тестирования', 'regression testing', 'smoke-тестирование'),
  d(QA, 'Тест-дизайн', 'тест-дизайна', 'техники тест-дизайна', 'техник тест-дизайна', 'test design', 'теория тестирования', 'теории тестирования', 'istqb'),
  d(QA, 'DevTools', 'chrome devtools', 'инструменты разработчика'),
  d(QA, 'Charles / Fiddler', 'charles', 'charles proxy', 'fiddler'),
  d(QA, 'BDD', 'cucumber', 'gherkin'),
  d(null, 'Unit-тесты', 'unit-тестов', 'unit-тестами', 'unit-тестирование', 'unit-тестирования', 'юнит-тесты', 'юнит-тестов', 'unit tests', 'unit testing', 'модульные тесты', 'модульное тестирование', 'tdd'),

  // ---- DevOps
  d(OPS, 'Docker', 'docker compose', 'docker-compose', 'докер'),
  d(OPS, 'Kubernetes', 'k8s', 'кубернетес', 'openshift'),
  d(OPS, 'Helm', 'helm charts'),
  d(OPS, 'Terraform', 'терраформ'),
  d(OPS, 'Ansible'),
  d(OPS, 'CI/CD', 'ci cd', 'cicd', 'ci-cd', 'continuous integration', 'непрерывная интеграция', 'непрерывной интеграции'),
  d(OPS, 'GitLab CI', 'gitlab-ci', 'gitlab ci/cd', 'gitlab runner', 'gitlab'),
  d(OPS, 'GitHub Actions', 'gh actions'),
  d(OPS, 'Jenkins'),
  d(OPS, 'TeamCity'),
  d(OPS, 'Argo CD', 'argocd', 'gitops'),
  d(OPS, 'Linux', 'линукс', 'unix', 'ubuntu', 'debian', 'centos'),
  d(OPS, 'Nginx'),
  d(OPS, 'Prometheus', 'victoriametrics'),
  d(OPS, 'Grafana', 'графана'),
  d(OPS, 'Zabbix'),
  d(OPS, 'AWS', 'amazon web services'),
  d(OPS, 'Azure', 'ms azure', 'microsoft azure', 'azure devops'),
  d(OPS, 'GCP', 'google cloud', 'google cloud platform'),
  d(OPS, 'Yandex Cloud', 'yandex.cloud', 'яндекс облако', 'яндекс.облако', 'vk cloud'),
  d(OPS, 'Сети (TCP/IP)', 'tcp/ip', 'сетевые протоколы', 'сетевых протоколов', 'модель osi', 'модели osi'),
  d(null, 'HTTP', 'http/https', 'http/2', 'протокол http', 'протокола http'),
  d(OPS, 'Виртуализация', 'виртуализации', 'vmware', 'proxmox', 'hyper-v'),
  d(OPS, 'Windows Server', 'active directory'),
  d(OPS, 'HashiCorp Vault'),
  d(OTHER, 'Информационная безопасность', 'информационной безопасности', 'devsecops', 'owasp', 'pentest', 'пентест'),

  // ---- design
  d(DES, 'Figma', 'фигма', 'figjam'),
  d(DES, 'Sketch'),
  d(DES, 'Adobe Photoshop', 'photoshop', 'фотошоп'),
  d(DES, 'Adobe Illustrator', 'illustrator'),
  d(DES, 'After Effects', 'adobe after effects'),
  d(DES, 'Прототипирование', 'прототипирования', 'прототипы', 'прототипов', 'прототип', 'prototyping', 'wireframe', 'wireframes', 'вайрфреймы'),
  d(DES, 'UX-исследования', 'ux-исследований', 'ux-исследование', 'ux исследования', 'ux research', 'custdev', 'кастдев', 'юзабилити', 'юзабилити-тестирование', 'юзабилити-тестирования', 'usability', 'usability testing', 'интервью с пользователями', 'пользовательские интервью', 'глубинные интервью'),
  d(DES, 'CJM / JTBD', 'cjm', 'customer journey map', 'customer journey', 'jtbd', 'jobs to be done'),
  d(DES, 'Дизайн-система', 'дизайн-системы', 'дизайн-систему', 'дизайн-систем', 'дизайн-системой', 'дизайн система', 'дизайн системы', 'design system', 'design systems', 'ui kit', 'ui-kit', 'ui-кит'),
  d(DES, 'UX/UI-дизайн', 'ux/ui', 'ui/ux', 'ux', 'ux-дизайн', 'ui-дизайн', 'ui/ux-дизайн', 'ux design', 'ui design', 'проектирование интерфейсов', 'проектирования интерфейсов', 'дизайн интерфейсов', 'дизайна интерфейсов'),
  d(DES, 'Адаптивный дизайн', 'адаптивного дизайна', 'responsive design', 'responsive', 'адаптив'),
  d(DES, 'Типографика', 'типографики', 'типографику', 'типографикой', 'typography'),
  d(DES, 'Motion-дизайн', 'motion design', 'моушн-дизайн', 'моушн', 'lottie'),
  d(DES, 'Графический дизайн', 'графического дизайна', 'graphic design'),
  d(DES, 'Tilda', 'тильда', 'webflow'),

  // ---- analysis and management
  d(AN, 'BPMN', 'bpmn 2.0'),
  d(AN, 'IDEF0 / EPC', 'idef0', 'epc', 'aris'),
  d(AN, 'UML', 'plantuml', 'sequence diagram', 'sequence-диаграммы', 'диаграммы последовательности'),
  d(AN, 'Use Case / User Story', 'use case', 'use cases', 'user story', 'user stories', 'пользовательские истории', 'пользовательских историй', 'варианты использования'),
  d(AN, 'Сбор требований', 'сбора требований', 'сбор и анализ требований', 'сбора и анализа требований', 'анализ требований', 'анализа требований', 'выявление требований', 'выявления требований', 'формализация требований', 'формализации требований', 'управление требованиями', 'requirements gathering', 'requirements analysis', 'requirements elicitation'),
  d(AN, 'ТЗ', 'техническое задание', 'технического задания', 'технические задания', 'технических заданий', 'техзадание', 'чтз', 'srs', 'brd'),
  d(AN, 'Проектирование интеграций', 'проектирования интеграций', 'описание интеграций', 'описания интеграций', 'интеграция систем', 'интеграции систем', 'проектирование api', 'проектирования api', 'esb'),
  d(AN, 'Бизнес-процессы', 'бизнес-процессов', 'моделирование бизнес-процессов', 'моделирования бизнес-процессов', 'описание бизнес-процессов', 'описания бизнес-процессов', 'business processes', 'business process modeling'),
  d(AN, 'Техническая документация', 'технической документации', 'техническую документацию', 'technical documentation', 'technical writing'),
  d(null, 'Jira', 'джира'),
  d(null, 'Confluence', 'конфлюенс'),
  d(null, 'YouTrack'),
  d(null, 'Miro'),
  d(MGMT, 'Agile', 'аджайл', 'agile-методологии', 'гибкие методологии', 'гибких методологий'),
  d(MGMT, 'Scrum', 'скрам'),
  d(MGMT, 'Kanban', 'канбан'),
  d(MGMT, 'Roadmap', 'product roadmap', 'роадмап', 'роадмапа', 'дорожная карта', 'дорожной карты', 'дорожную карту'),
  d(MGMT, 'Unit-экономика', 'unit-экономики', 'unit-экономику', 'unit-экономикой', 'юнит-экономика', 'юнит-экономики', 'юнит-экономику', 'unit economics', 'unit-economics'),
  d(MGMT, 'Управление бэклогом', 'бэклог', 'бэклога', 'бэклогом', 'беклог', 'backlog', 'приоритизация', 'приоритизации', 'приоритизацию', 'prioritization'),
  d(MGMT, 'Продуктовые гипотезы', 'продуктовых гипотез', 'проверка гипотез', 'проверки гипотез', 'проверку гипотез', 'тестирование гипотез', 'product discovery'),
  d(MGMT, 'Продуктовые метрики', 'продуктовых метрик', 'метрики продукта', 'метрик продукта', 'product metrics', 'kpi', 'okr'),
  d(MGMT, 'Управление проектами', 'управления проектами', 'управление проектом', 'project management', 'pmbok', 'ms project'),
  d(MGMT, 'Управление командой', 'управления командой', 'руководство командой', 'руководства командой', 'team management', 'people management', 'team leadership', 'менторинг', 'наставничество'),
  d(MGMT, 'Работа со стейкхолдерами', 'стейкхолдерами', 'стейкхолдеры', 'стейкхолдеров', 'stakeholders', 'stakeholder management'),
  d(MGMT, 'P&L', 'бюджетирование', 'бюджетирования', 'финансовая модель', 'финансовой модели'),
  d(MGMT, 'Go-to-market', 'go to market', 'gtm'),
  d(null, 'CRM', 'amocrm', 'salesforce'),
  d(null, 'ERP', 'erp-системы', 'erp-систем'),
  d(null, 'SAP', 'abap'),
  d(null, 'SEO'),

  // ---- general
  d(null, 'Git', 'гит', 'github', 'bitbucket', 'gitflow', 'git flow'),
  d(null, 'ООП', 'oop', 'объектно-ориентированное программирование', 'объектно-ориентированного программирования', 'object-oriented programming'),
  d(null, 'Алгоритмы', 'алгоритмов', 'алгоритмы и структуры данных', 'алгоритмов и структур данных', 'структуры данных', 'структур данных', 'algorithms', 'data structures'),
  d(null, 'Паттерны проектирования', 'паттернов проектирования', 'паттерны', 'паттернов', 'шаблоны проектирования', 'шаблонов проектирования', 'design patterns', 'gof'),
  d(null, 'Clean Architecture', 'чистая архитектура', 'чистой архитектуры'),
  d(null, 'Code review', 'code-review', 'код-ревью', 'ревью кода'),
  d(null, 'Английский язык', 'английского языка', 'английским языком', 'английский', 'английского', 'английским', 'english', 'upper-intermediate', 'upper intermediate'),

  // ---- other platforms
  d(OTHER, 'Unity', 'unity3d', 'unity 3d'),
  d(OTHER, 'Unreal Engine', 'unreal', 'ue4', 'ue5'),
  d(OTHER, 'Embedded', 'микроконтроллеры', 'микроконтроллеров', 'stm32', 'rtos', 'freertos', 'arduino'),
  d(OTHER, 'Qt', 'qml'),
  d(OTHER, 'STL'),
  d(OTHER, 'CMake'),
  d(OTHER, 'Blockchain', 'блокчейн', 'solidity', 'web3', 'смарт-контракты', 'смарт-контрактов'),
  d(BE, 'СКД', 'система компоновки данных', 'системы компоновки данных'),
  d(BE, 'БСП', 'библиотека стандартных подсистем'),
  d(BE, 'Управляемые формы', 'управляемых форм', 'управляемых формах'),
  d(BE, '1С:ЗУП', '1c:зуп', '1с зуп', 'зуп'),
  d(BE, '1С:ERP', '1c:erp', '1с erp', '1c erp'),
  d(BE, '1С:Бухгалтерия', '1c:бухгалтерия', '1с бухгалтерия', 'бухгалтерия предприятия', '1с:бп'),
]

/* ---------- lookup ---------- */

function foldKey(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ')
}

/** Names win over aliases, so «C» resolves to C even though it has no bare alias. */
const BY_KEY = new Map<string, SkillEntry>()
for (const entry of SKILL_DICT) BY_KEY.set(foldKey(entry.name), entry)
for (const entry of SKILL_DICT) {
  for (const alias of entry.aliases) {
    const key = foldKey(alias)
    if (!BY_KEY.has(key)) BY_KEY.set(key, entry)
  }
}

const copy = (entry: SkillEntry): Skill => ({ name: entry.name, aliases: [...entry.aliases] })

/** Dictionary skill for a name or alias, or a plain one-spelling skill when unknown. */
export function toSkill(name: string): Skill {
  const entry = BY_KEY.get(foldKey(String(name ?? '')))
  return entry ? copy(entry) : sk(String(name ?? '').trim())
}

/* ---------- search ---------- */

/**
 * Spellings that are also ordinary words. They stay in `aliases` (a resume
 * that lists «Go, Express, REST» must match) but are left out of the plain
 * search below; a vacancy text only yields them through CONTEXT_RULES.
 */
const CONTEXT_ONLY = new Set(['go', 'rest', 'express', 'compose', 'c/c++', 'язык c', 'ansi c'])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ALIAS_OWNER = new Map<string, SkillEntry>()
for (const entry of SKILL_DICT) {
  for (const alias of entry.aliases) {
    const key = alias.replace(/ё/g, 'е')
    if (!CONTEXT_ONLY.has(key) && !ALIAS_OWNER.has(key)) ALIAS_OWNER.set(key, entry)
  }
}

/**
 * One alternation of every alias, longest first, compiled once. The text is
 * lower-cased beforehand, so the pattern has no flags besides `g` and no
 * quantifiers: matching is linear in the text length.
 */
const PLAIN_RE = new RegExp(
  `(?<![a-zа-я0-9])(?:${[...ALIAS_OWNER.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|')})(?![a-zа-я0-9])`,
  'g',
)

const W = 'A-Za-zА-Яа-яЁё0-9_'
const token = (word: string, before = '', after = ''): RegExp =>
  new RegExp(`(?<![${W}${before}])${word}(?![${W}${after}])`, 'g')

// preceded by list punctuation, a bullet, a Russian word or an English connective
const TECH_BEFORE = /(?:[,;/(|+•·:*–—-]|[а-яё]|(?<![a-z])(?:in|with|using|and|or|of|on|language|languages|experience|knowledge))\s?$/i
// followed by list punctuation, the end of the line or the end of a sentence
const TECH_AFTER = /^\s?(?:[,;/()|+•·:]|\.(?:\s|$)|\n|$)/
const ROLE_AFTER = /^[\s-]?(?:\d|lang|developer|engineer|разработчик|программист|инженер|backend|бэкенд|бекенд|сервис|микросервис|service|microservice|stack|стек)/i

interface ContextRule {
  name: string
  token: RegExp
  accept: (before: string, after: string) => boolean
}

const inList = (before: string, after: string) => TECH_BEFORE.test(before) || TECH_AFTER.test(after)

/** Case-sensitive rules for the ambiguous spellings; run over the original text. */
const CONTEXT_RULES: ContextRule[] = [
  {
    name: 'Go',
    token: token('Go', '.+#-'),
    accept: (before, after) => !/^[\s-]to(?![a-z])/i.test(after) && (inList(before, after) || ROLE_AFTER.test(after)),
  },
  {
    name: 'C',
    token: token('C', "&.'’+#-", "&'’+#-"),
    accept: (before, after) =>
      /^\s?[,/]\s?C\+\+/.test(after) ||
      /C\+\+\s?[,/]\s?$/.test(before) ||
      /(?:язык[а-яё]{0,2}|ANSI|[Ee]mbedded|чист[а-яё]{2,3})\s(?:программирования\s)?$/.test(before) ||
      /^\s(?:language|programming)(?![a-z])/i.test(after),
  },
  {
    name: 'R',
    token: token('R', "&.'’+#-", "&'’+#-"),
    accept: (before, after) =>
      /(?:Python|SQL|SAS|Julia|MATLAB|Stata|SPSS|Excel)\s?(?:[,/]|или|и|or|and)\s?$/.test(before) ||
      /^\s?(?:[,/]|или|и|or|and)\s?(?:Python|SQL|SAS|Julia|MATLAB|Stata|SPSS)/.test(after) ||
      /язык[а-яё]{0,2}\s(?:программирования\s)?$/.test(before) ||
      /^\s(?:language|programming)(?![a-z])/i.test(after),
  },
  {
    name: 'REST API',
    token: token('REST(?:ful)?'),
    accept: (_before, after) => !/^[ -]assured/i.test(after),
  },
  {
    name: 'Express.js',
    token: token('Express', '', '.'),
    accept: inList,
  },
  {
    name: 'Jetpack Compose',
    token: token('Compose'),
    accept: (before, after) => !/docker[ -]$/i.test(before) && (inList(before, after) || /^ (?:Multiplatform|UI)/.test(after)),
  },
]

const CONTEXT_ENTRIES = CONTEXT_RULES.map((rule) => SKILL_DICT.find((e) => e.name === rule.name)!)

const LINK_RE = /(?:https?:\/\/|www\.)\S+/gi
const CONTEXT_WINDOW = 28

/**
 * Dictionary skills mentioned in the text, in order of first appearance.
 * Links are skipped: a URL slug is not a requirement.
 */
export function findSkills(text: string): Skill[] {
  if (typeof text !== 'string' || !text) return []
  // İ is the only character whose lower-case form is longer; replacing it keeps offsets equal
  const source = text
    .slice(0, MAX_TEXT_CHARS)
    .replace(LINK_RE, ' ')
    .replace(/İ/g, 'I')
    .replace(/[ \t  ]+/g, ' ')
  const lower = source.toLowerCase().replace(/ё/g, 'е')

  const hits: Array<{ at: number; entry: SkillEntry }> = []
  for (const m of lower.matchAll(PLAIN_RE)) {
    hits.push({ at: m.index, entry: ALIAS_OWNER.get(m[0])! })
  }
  CONTEXT_RULES.forEach((rule, i) => {
    for (const m of source.matchAll(rule.token)) {
      const at = m.index
      const end = at + m[0].length
      // a line start counts as a boundary, not as context
      const before = source.slice(Math.max(0, at - CONTEXT_WINDOW), at)
      const after = source.slice(end, end + CONTEXT_WINDOW)
      if (rule.accept(before, after)) hits.push({ at, entry: CONTEXT_ENTRIES[i] })
    }
  })
  hits.sort((a, b) => a.at - b.at)

  const seen = new Set<string>()
  const found: Skill[] = []
  for (const { entry } of hits) {
    if (seen.has(entry.name)) continue
    seen.add(entry.name)
    found.push(copy(entry))
  }
  return found
}

/* ---------- category ---------- */

const TITLE_RULES: Array<[RegExp, Category]> = [
  [/дизайнер|designer/, 'Дизайн'],
  [/(?<![a-z])qa(?![a-z])|тестировщик|тестирован|(?<![a-z])tester|sdet|test engineer|test automation|автотест|автоматизатор|quality assurance/, 'QA'],
  [/системн[а-я]+ аналитик|бизнес[- ]аналитик|business analyst|system analyst|systems analyst/, 'Аналитика'],
  [/аналитик[а-я]* данных|(?<![a-z])data(?![a-z])|(?<![a-z])(?:ml|ai|nlp|cv|ds|llm|mlops|bi|etl|dwh)(?![a-z])|machine learning|deep learning|машинн[а-я]+ обучени|computer vision|дата[- ]/, 'Data и ML'],
  [/аналитик|analyst/, 'Аналитика'],
  [/менеджер|manager|руководител|team ?lead|тимлид|tech ?lead|техлид|product owner|scrum[- ]master|скрам[- ]мастер|продакт|проджект|директор|head of|(?<![a-z])c[tp]o(?![a-z])/, 'Менеджмент'],
  [/devops|devsecops|(?<![a-z])sre(?![a-z])|системн[а-я]+ администратор|сисадмин|sysadmin|system administrator|platform engineer|инфраструктур/, 'DevOps'],
  [/unity|unreal|game ?dev|геймдев|gameplay|embedded|встраиваем/, 'Другое'],
  [/(?<![a-z])ios(?![a-z])|android|андроид|mobile|мобильн|flutter|react native|swift/, 'Mobile'],
  [/full[ -]?stack|фулл?стек|node(?![a-z])/, 'Backend'],
  [/front[ -]?end|фронт[- ]?[еэ]нд|(?<![a-z])react|(?<![a-z])vue|angular|svelte|верстальщик|javascript|typescript|(?<![a-z])js(?![a-z])|html/, 'Frontend'],
  [/back[ -]?end|бэк[- ]?[еэ]нд|бек[- ]?[еэ]нд|(?<![a-z])java(?![a-z])|python|c#|с#|\.net|dotnet|(?<![a-z])go(?![a-z])|golang|(?<![a-z])php|ruby|rust|scala|c\+\+|с\+\+|1с|1c|kotlin|laravel|django|spring|битрикс|bitrix/, 'Backend'],
  [/(?<![a-z])(?:ux|ui)(?![a-z])/, 'Дизайн'],
  [/(?<![a-z])(?:product|project)(?![a-z])/, 'Менеджмент'],
]

/** Direction of a vacancy: by title keywords, else by what most of its skills belong to. */
export function inferCategory(title: string, skills: Skill[]): Category {
  const t = foldKey(String(title ?? '').slice(0, 300))
  for (const [re, category] of TITLE_RULES) {
    if (re.test(t)) return category
  }
  const counts = new Map<Category, number>()
  for (const skill of Array.isArray(skills) ? skills : []) {
    const category = BY_KEY.get(foldKey(String(skill?.name ?? '')))?.category
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  let best: Category = 'Другое'
  let bestCount = 0
  // Map keeps insertion order, so a tie goes to the category seen first
  for (const [category, count] of counts) {
    if (count > bestCount) {
      best = category
      bestCount = count
    }
  }
  return best
}
