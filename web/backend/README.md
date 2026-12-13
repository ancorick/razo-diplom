# CV Match — backend

REST API на Node.js (Express 5) и PostgreSQL. PostgreSQL запускается в Docker (`../docker-compose.yml`): БД `cvmatch`, пользователь `cvmatch`, пароль `cvmatch`, порт 5434. Фронтенд (`../frontend`) работает через это API.

## Запуск

```bash
cd web/backend
npm install
cp .env.example .env      # уже настроен на Docker-базу; ADMIN_TOKEN и AUTH_SECRET — по желанию
npm run db:up             # PostgreSQL в Docker
npm run dev               # http://localhost:4000/api/health
```

При старте сервер сам создаёт таблицы и, если база пустая, загружает демо-данные (`src/db/demo-data.json` — тот же набор, на котором собран интерфейс; обновляется командой `npm run export-demo` во фронтенде).

`npm run db:init -- --reset` — удалить все строки и загрузить демо-данные заново (то же делает кнопка «Сбросить демо-данные» у администратора).

## Аккаунты

| Роль | Почта | Пароль |
|---|---|---|
| Администратор | admin@example.am | admin123 |
| HR | hr.hovhannisyan@example.am | hr12345 |
| HR | hr.gevorgyan@example.am | hr12345 |
| HR, ждёт одобрения | hr.davtyan@example.am | hr12345 |

Пароли хранятся как scrypt-хэши, браузер получает подписанный токен (`Authorization: Bearer <token>`, 7 дней). Кандидаты после регистрации активны сразу, рекрутеры — в статусе `pending` до одобрения администратором. `ADMIN_TOKEN` из `.env` тоже принимается как токен администратора (удобно для Postman).

## Ресурсы и права

| Ресурс | Статусы | Чтение | Запись |
|---|---|---|---|
| `/api/users` | `pending`, `approved`, `banned`, `deleted` | admin | admin |
| `/api/vacancies` | `pending`, `approved`, `rejected`, `archived`, `deleted` | все | admin |
| `/api/applications` | `pending`, `reviewing`, `approved`, `rejected`, `deleted` | hr, admin | создать — любой вошедший; менять — hr, admin |
| `/api/checks` | — | admin | создать — все (статистика проверок) |
| `/api/pool` | — | hr, admin | создать/обновить по email — любой вошедший |
| `/api/screenings` | — | hr, admin | hr, admin |

Методы у каждого ресурса:

| Метод | Путь | Что делает | Коды |
|---|---|---|---|
| GET | `/api/{res}` | список; `?status=`, фильтры, `?limit=&offset=` | 200, 400, 401, 403 |
| GET | `/api/{res}/:id` | одна запись | 200, 400, 401, 403, 404 |
| POST | `/api/{res}` | создать | 201, 400, 401, 403, 409, 422 |
| PUT | `/api/{res}/:id` | полное обновление | 200, 400, 404, 409 |
| PATCH | `/api/{res}/:id` | частичное обновление | 200, 400, 404, 409 |
| PATCH | `/api/{res}/:id/status` | сменить статус | 200, 400, 401, 403, 404 |
| DELETE | `/api/{res}/:id` | мягкое удаление (`status = deleted`); у ресурсов без статуса — удаление строки | 200 / 204, 404, 409 |
| DELETE | `/api/{res}/:id?hard=true` | удалить строку — только admin | 204, 401, 403, 404 |

Удалённые записи видит только администратор.

Дополнительно: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/admin/stats` (количество записей по статусам), `POST /api/admin/reset`.

Ошибки: 400 — валидация или неверный JSON, 401 — нет или недействителен токен, 403 — нет прав, заблокирован или ждёт одобрения, 404 — нет записи или маршрута, 409 — дубликат (email, повторный отклик) или повторное удаление, 422 — ссылка на несуществующую запись, 413 — слишком большое тело, 500 — внутренняя ошибка. Тело ошибки: `{ "error": "...", "details": { "поле": "причина" } }`.

## Postman

Импортируйте `postman/cvmatch.postman_collection.json`. Выполните «auth → Login admin»: токен сохранится в переменную коллекции `token` и подставится во все запросы. `baseUrl` по умолчанию `http://localhost:4000`.
