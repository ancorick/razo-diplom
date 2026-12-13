# CV Match

```
web/
├── frontend/   React + Vite (интерфейс)          → http://localhost:5173
└── backend/    Node.js + Express + PostgreSQL (API) → http://localhost:4000
```

Нужны Node.js 20.6+ и Docker (PostgreSQL запускается в контейнере, всё настроено в `docker-compose.yml`).

## Первый запуск

```bash
# 1. API
cd web/backend
npm install
cp .env.example .env     # ничего менять не нужно
npm run db:up            # PostgreSQL в Docker: БД cvmatch, логин cvmatch / пароль cvmatch, порт 5434
npm run dev              # таблицы и демо-данные создаются сами; проверка: http://localhost:4000/api/health

# 2. Интерфейс — во втором терминале
cd web/frontend
npm install
npm run dev              # откройте http://localhost:5173
```

## Дальше

Каждый раз достаточно двух команд в двух терминалах:

```bash
cd web/backend  && npm run db:up && npm run dev
cd web/frontend && npm run dev
```

Фронтенд берёт все данные из API (`VITE_API_URL`, по умолчанию `http://localhost:4000/api`), поэтому бэкенд должен быть запущен.

## Вход

| Роль | Почта | Пароль |
|---|---|---|
| Администратор | admin@example.am | admin123 |
| HR | hr.hovhannisyan@example.am | hr12345 |

Кандидаты регистрируются сами на странице входа. Новые рекрутеры ждут одобрения администратора (вкладка «Пользователи»).

Подробнее: [frontend/README.md](frontend/README.md) и [backend/README.md](backend/README.md) (методы API, статус-коды, коллекция Postman).

## База данных (Docker)

| Параметр | Значение |
|---|---|
| Хост / порт | localhost:5434 |
| База | cvmatch |
| Пользователь / пароль | cvmatch / cvmatch |

При первом запуске контейнер сам создаёт таблицы и демо-данные. `npm run db:down` останавливает контейнер (данные сохраняются в томе `cvmatch-pgdata`); `docker compose down -v` из `web/` удаляет и данные. `npm run db:init -- --reset` или кнопка «Сбросить демо-данные» под админом — заново заполнить демо-данными.
