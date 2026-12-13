import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { Router } from 'express'
import { query } from './db.js'
import { camelize, HttpError } from './http.js'

const scryptAsync = promisify(scrypt)
const SECRET = process.env.AUTH_SECRET || 'dev-only-secret-change-me'
if (!process.env.AUTH_SECRET) console.warn('AUTH_SECRET is not set: using a development secret')
const TOKEN_TTL_S = 7 * 24 * 3600
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = await scryptAsync(password, salt, 32)
  return `scrypt$${salt}$${hash.toString('hex')}`
}

async function verifyPassword(password, stored) {
  const [kind, salt, hex] = (stored ?? '').split('$')
  if (kind !== 'scrypt' || !salt || !hex) return false
  const hash = await scryptAsync(password, salt, 32)
  const expected = Buffer.from(hex, 'hex')
  return expected.length === hash.length && timingSafeEqual(expected, hash)
}

const b64 = (s) => Buffer.from(s).toString('base64url')
const sign = (data) => createHmac('sha256', SECRET).update(data).digest('base64url')

export function issueToken(user) {
  const payload = b64(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S }))
  return `${payload}.${sign(payload)}`
}

function readToken(token) {
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const a = Buffer.from(signature)
  const b = Buffer.from(sign(payload))
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString())
    return data.exp > Date.now() / 1000 ? data : null
  } catch {
    return null
  }
}

function adminTokenOk(token) {
  const expected = process.env.ADMIN_TOKEN
  if (!expected) return false
  const a = Buffer.from(token)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Public shape of a user row: never the password hash. */
export function publicUser(row) {
  const { passwordHash: _hash, ...user } = camelize(row)
  return { ...user, id: String(user.id) }
}

/**
 * Sets req.user for "Authorization: Bearer <token>": a signed user token, or ADMIN_TOKEN (API admin,
 * handy in Postman). Only approved accounts are signed in; others get req.authError.
 */
export async function authenticate(req, _res, next) {
  const match = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')
  if (!match) return next()
  if (adminTokenOk(match[1])) {
    req.user = { id: null, role: 'admin', name: 'API admin', status: 'approved' }
    return next()
  }
  const data = readToken(match[1])
  if (!data) {
    req.authError = 'Токен недействителен или истёк: войдите заново'
    return next()
  }
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [data.sub])
  const user = rows[0]
  if (!user || user.status === 'deleted') req.authError = 'Аккаунт не найден'
  else if (user.status === 'banned') req.authError = 'Аккаунт заблокирован администратором'
  else if (user.status === 'pending') req.authError = 'Аккаунт ожидает подтверждения администратором'
  else req.user = user
  next()
}

/** 401 when nobody is signed in, 403 when the role does not fit. rule: 'public' | 'auth' | Role[] */
export function allow(rule) {
  return (req, _res, next) => {
    if (rule === 'public') return next()
    if (!req.user) return next(new HttpError(401, req.authError ?? 'Нужна авторизация: войдите в аккаунт'))
    if (rule !== 'auth' && !rule.includes(req.user.role)) return next(new HttpError(403, 'Недостаточно прав для этого действия'))
    next()
  }
}

export const isAdmin = (req) => req.user?.role === 'admin'

export const authRouter = Router()

authRouter.post('/register', async (req, res) => {
  const { name, email, password, role = 'candidate' } = req.body ?? {}
  const errors = {}
  if (typeof name !== 'string' || name.trim().split(/\s+/).length < 2) errors.name = 'укажите фамилию и имя'
  if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) errors.email = 'неверный email'
  if (typeof password !== 'string' || password.length < 6) errors.password = 'не короче 6 символов'
  if (!['candidate', 'hr'].includes(role)) errors.role = 'candidate или hr'
  if (Object.keys(errors).length) throw new HttpError(400, 'Ошибка валидации', errors)

  // candidates start right away; recruiter accounts wait for the admin
  const status = role === 'hr' ? 'pending' : 'approved'
  const { rows } = await query(
    `INSERT INTO users (name, email, role, status, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [name.trim(), email.trim(), role, status, await hashPassword(password)],
  )
  const user = rows[0]
  res
    .status(201)
    .location(`/api/users/${user.id}`)
    .json({
      user: publicUser(user),
      token: status === 'approved' ? issueToken(user) : null,
      message: status === 'approved' ? null : 'Аккаунт рекрутера создан и ждёт подтверждения администратором',
    })
})

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {}
  if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Укажите email и пароль')
  const { rows } = await query('SELECT * FROM users WHERE lower(email) = lower($1)', [email.trim()])
  const user = rows[0]
  if (!user || user.status === 'deleted' || !(await verifyPassword(password, user.password_hash))) {
    throw new HttpError(401, 'Неверная почта или пароль')
  }
  if (user.status === 'banned') throw new HttpError(403, 'Аккаунт заблокирован администратором')
  if (user.status === 'pending') throw new HttpError(403, 'Аккаунт ожидает подтверждения администратором')
  res.json({ user: publicUser(user), token: issueToken(user) })
})

authRouter.get('/me', allow('auth'), (req, res) => {
  if (req.user.id === null) return res.json({ id: null, name: req.user.name, role: 'admin', status: 'approved', email: '' })
  res.json(publicUser(req.user))
})
