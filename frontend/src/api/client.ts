export const PRINCIPAL_ROLE = {
  admin: 'Admin',
  client: 'Client',
} as const
export type PrincipalRole = typeof PRINCIPAL_ROLE[keyof typeof PRINCIPAL_ROLE]

export const BOOKING_FORMAT = {
  individual: 'Individual',
  group: 'Group',
} as const
export type BookingFormat = typeof BOOKING_FORMAT[keyof typeof BOOKING_FORMAT]

export const BOOKING_CAPACITY = {
  individual: 1,
  groupMinimum: 2,
  groupMaximum: 2_147_483_647,
} as const

export const BOOKING_STATUS = {
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  inProgress: 'InProgress',
  past: 'Past',
} as const
export type BookingStatus = typeof BOOKING_STATUS[keyof typeof BOOKING_STATUS]

export interface Admin {
  id: string
  firstName: string
  lastName: string
  phone: string
  businessName: string | null
  calendarSlug: string
}

export interface Client {
  id: string
  firstName: string
  lastName: string
  phone: string
}

export interface Schedule {
  workingDays: number[]
  startTime: string
  endTime: string
  format: BookingFormat
  maxParticipants: number
}

export interface BookingSlot {
  date: string
  startTime: string
  available: number
  capacity: number
  started: boolean
}

export interface ClientBooking {
  id: string
  date: string
  startTime: string
  status: BookingStatus
  refreshAt: number | null
  adminName: string
  businessName: string | null
}

export interface PublicCalendar {
  timeZone?: string
  admin: { name: string; businessName: string | null }
  schedule: (Schedule & { slotDurationMinutes: number }) | null
  slots: BookingSlot[]
  message?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string | null
  readonly requestVersion: string | null

  constructor(message: string, status: number, code: string | null = null, requestVersion: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestVersion = requestVersion
  }
}

export class ApiNetworkError extends Error {
  constructor(message = 'Не удалось связаться с сервером. Проверьте подключение и повторите попытку.') {
    super(message)
    this.name = 'ApiNetworkError'
  }
}

export class ApiResponseError extends Error {
  constructor(message = 'Сервер вернул ответ в неожиданном формате.') {
    super(message)
    this.name = 'ApiResponseError'
  }
}

type JsonObject = Record<string, unknown>
type ResponseParser<T> = (value: unknown) => T

function isJsonObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readObject(value: unknown, label: string): JsonObject {
  if (!isJsonObject(value)) {
    throw new ApiResponseError(`Некорректный ответ сервера: ${label}.`)
  }
  return value
}

function readString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiResponseError(`Некорректный ответ сервера: ${label}.`)
  }
  return value
}

function readNullableString(value: unknown, label: string): string | null {
  if (value === null) return null
  return readString(value, label)
}

function readInteger(value: unknown, label: string, minimum = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum) {
    throw new ApiResponseError(`Некорректный ответ сервера: ${label}.`)
  }
  return value
}

function readDate(value: unknown, label: string): string {
  const date = readString(value, label)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ApiResponseError(`Некорректный ответ сервера: ${label}.`)
  }
  const parsed = new Date(`${date}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new ApiResponseError(`Некорректный ответ сервера: ${label}.`)
  }
  return date
}

function readTime(value: unknown, label: string): string {
  const time = readString(value, label)
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new ApiResponseError(`Некорректный ответ сервера: ${label}.`)
  }
  return time
}

function readBookingFormat(value: unknown): BookingFormat {
  if (value !== BOOKING_FORMAT.individual && value !== BOOKING_FORMAT.group) {
    throw new ApiResponseError('Сервер вернул неизвестный формат записи.')
  }
  return value
}

function readBookingStatus(value: unknown): BookingStatus {
  if (value !== BOOKING_STATUS.confirmed && value !== BOOKING_STATUS.cancelled
    && value !== BOOKING_STATUS.inProgress && value !== BOOKING_STATUS.past) {
    throw new ApiResponseError('Сервер вернул неизвестный статус записи.')
  }
  return value
}

function parseAdmin(value: unknown): Admin {
  const admin = readObject(value, 'профиль администратора')
  return {
    id: readString(admin.id, 'идентификатор администратора'),
    firstName: readString(admin.firstName, 'имя администратора'),
    lastName: readString(admin.lastName, 'фамилия администратора'),
    phone: readString(admin.phone, 'телефон администратора'),
    businessName: readNullableString(admin.businessName, 'название организации'),
    calendarSlug: readString(admin.calendarSlug, 'ссылка календаря'),
  }
}

function parseClient(value: unknown): Client {
  const client = readObject(value, 'профиль клиента')
  return {
    id: readString(client.id, 'идентификатор клиента'),
    firstName: readString(client.firstName, 'имя клиента'),
    lastName: readString(client.lastName, 'фамилия клиента'),
    phone: readString(client.phone, 'телефон клиента'),
  }
}

function parseSchedule(value: unknown): Schedule {
  const schedule = readObject(value, 'рабочее расписание')
  if (!Array.isArray(schedule.workingDays)) {
    throw new ApiResponseError('Сервер вернул некорректные рабочие дни.')
  }

  const workingDays = schedule.workingDays.map((day) => {
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) {
      throw new ApiResponseError('Сервер вернул некорректные рабочие дни.')
    }
    return day
  })
  const format = readBookingFormat(schedule.format)
  const maxParticipants = readInteger(schedule.maxParticipants, 'вместимость записи', 1)
  if ((format === BOOKING_FORMAT.individual && maxParticipants !== BOOKING_CAPACITY.individual)
    || (format === BOOKING_FORMAT.group && (maxParticipants < BOOKING_CAPACITY.groupMinimum || maxParticipants > BOOKING_CAPACITY.groupMaximum))) {
    throw new ApiResponseError('Сервер вернул несовместимый формат и вместимость записи.')
  }

  return {
    workingDays,
    startTime: readTime(schedule.startTime, 'начало рабочего времени'),
    endTime: readTime(schedule.endTime, 'конец рабочего времени'),
    format,
    maxParticipants,
  }
}

function parseCalendarSchedule(value: unknown): Schedule & { slotDurationMinutes: number } {
  const schedule = readObject(value, 'расписание календаря')
  return {
    ...parseSchedule(schedule),
    slotDurationMinutes: readInteger(schedule.slotDurationMinutes, 'продолжительность слота', 1),
  }
}

function parseBookingSlot(value: unknown): BookingSlot {
  const slot = readObject(value, 'временной слот')
  const available = readInteger(slot.available, 'количество свободных мест')
  const capacity = readInteger(slot.capacity, 'вместимость слота', 1)
  if (available > capacity) {
    throw new ApiResponseError('Сервер вернул некорректную доступность слота.')
  }

  return {
    date: readDate(slot.date, 'дата слота'),
    startTime: readTime(slot.startTime, 'время слота'),
    available,
    capacity,
    started: slot.started === true,
  }
}

function parseClientBooking(value: unknown): ClientBooking {
  const booking = readObject(value, 'запись клиента')
  return {
    id: readString(booking.id, 'идентификатор записи'),
    date: readDate(booking.date, 'дата записи'),
    startTime: readTime(booking.startTime, 'время записи'),
    status: readBookingStatus(booking.status),
    refreshAt: booking.refreshAfterSeconds == null ? null
      : Date.now() + readInteger(booking.refreshAfterSeconds, 'срок обновления записи', 1) * 1000,
    adminName: readString(booking.adminName, 'имя специалиста'),
    businessName: readNullableString(booking.businessName, 'название организации'),
  }
}

function parseMessage(value: unknown): { message: string } {
  const response = readObject(value, 'сообщение')
  return { message: readString(response.message, 'текст сообщения') }
}

function parseAdminSession(value: unknown): { admin: Admin } {
  return { admin: parseAdmin(readObject(value, 'сессия администратора').admin) }
}

function parseAdminMe(value: unknown): { admin: Admin; schedule: Schedule | null } {
  const response = readObject(value, 'личный кабинет администратора')
  return {
    admin: parseAdmin(response.admin),
    schedule: response.schedule === null ? null : parseSchedule(response.schedule),
  }
}

function parseAdminSchedule(value: unknown): { schedule: Schedule; calendarLink: string; message: string } {
  const response = readObject(value, 'сохранённое расписание')
  return {
    schedule: parseSchedule(response.schedule),
    calendarLink: readString(response.calendarLink, 'ссылка календаря'),
    message: readString(response.message, 'сообщение о сохранении'),
  }
}

function parsePublicCalendar(value: unknown): PublicCalendar {
  const response = readObject(value, 'публичный календарь')
  const admin = readObject(response.admin, 'профиль специалиста')
  if (!Array.isArray(response.slots)) {
    throw new ApiResponseError('Сервер вернул некорректный список временных слотов.')
  }

  const calendar: PublicCalendar = {
    timeZone: typeof response.timeZone === 'string' ? response.timeZone : undefined,
    admin: {
      name: readString(admin.name, 'имя специалиста'),
      businessName: readNullableString(admin.businessName, 'название организации'),
    },
    schedule: response.schedule === null ? null : parseCalendarSchedule(response.schedule),
    slots: response.slots.map(parseBookingSlot),
  }
  if (response.message !== undefined && response.message !== null) {
    calendar.message = readString(response.message, 'сообщение календаря')
  }
  return calendar
}

function parseBookingCreated(value: unknown): {
  booking: { id: string; date: string; startTime: string; status: BookingStatus }
  message: string
} {
  const response = readObject(value, 'созданная запись')
  const booking = readObject(response.booking, 'данные созданной записи')
  return {
    booking: {
      id: readString(booking.id, 'идентификатор записи'),
      date: readDate(booking.date, 'дата записи'),
      startTime: readTime(booking.startTime, 'время записи'),
      status: readBookingStatus(booking.status),
    },
    message: readString(response.message, 'подтверждение записи'),
  }
}

function parseClientMe(value: unknown): { client: Client } {
  const response = readObject(value, 'личный кабинет клиента')
  return { client: parseClient(response.client) }
}

function parseClientBookings(value: unknown): { bookings: ClientBooking[] } {
  const response = readObject(value, 'список записей клиента')
  if (!Array.isArray(response.bookings)) {
    throw new ApiResponseError('Сервер вернул некорректный список записей.')
  }
  return { bookings: response.bookings.map(parseClientBooking) }
}

// Only a change notification for other tabs. Authentication stays in Laravel's HttpOnly cookie.
export function sessionVersion(role: PrincipalRole): string | null {
  return localStorage.getItem(`booking_change_${role}`)
}

export function notifyLogin(role: PrincipalRole): string {
  const version = String(Date.now())
  localStorage.setItem(`booking_change_${role}`, version)
  return version
}

export function notifyLogout(role: PrincipalRole): void {
  localStorage.removeItem(`booking_change_${role}`)
}

async function request<T>(
  path: string,
  parser: ResponseParser<T>,
  options: RequestInit = {},
  role?: PrincipalRole,
): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  headers.set('Accept', 'application/json')
  if (options.method && typeof document !== 'undefined') {
    const xsrf = document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))
    if (xsrf) headers.set('X-XSRF-TOKEN', decodeURIComponent(xsrf.slice('XSRF-TOKEN='.length)))
  }

  const version = role ? sessionVersion(role) : null

  let response: Response
  try {
    response = await fetch(`/api${path}`, { ...options, credentials: 'same-origin', headers })
  } catch (exception) {
    if (exception instanceof Error && exception.name === 'AbortError') throw exception
    throw new ApiNetworkError()
  }

  let body: string
  try {
    body = await response.text()
  } catch (exception) {
    if (exception instanceof Error && exception.name === 'AbortError') throw exception
    throw new ApiNetworkError('Соединение с сервером прервалось до получения ответа.')
  }

  let payload: unknown = null
  if (body.trim() !== '') {
    try {
      payload = JSON.parse(body)
    } catch {
      if (response.ok) {
        throw new ApiResponseError('Сервер вернул некорректный JSON.')
      }
    }
  }

  if (!response.ok) {
    const error = isJsonObject(payload) && isJsonObject(payload.error) ? payload.error : null
    const message = error && typeof error.message === 'string' && error.message.trim() !== ''
      ? error.message
      : `Ошибка запроса (${response.status}).`
    const code = error && typeof error.code === 'string' ? error.code : null
    throw new ApiError(message, response.status, code, version)
  }

  if (body.trim() === '') {
    throw new ApiResponseError(`Сервер вернул пустой ответ (${response.status}).`)
  }

  return parser(payload)
}

export interface AdminRegistrationPayload {
  firstName: string
  lastName: string
  phone: string
  businessName?: string
  otp: string
}

export interface PhoneLoginPayload {
  phone: string
  otp: string
}

export interface ClientLoginPayload extends PhoneLoginPayload {
  firstName?: string
  lastName?: string
}

export interface BookingPayload {
  date: string
  startTime: string
}

export function isUncertainResult(error: unknown): boolean {
  return error instanceof ApiNetworkError || error instanceof ApiResponseError
    || (error instanceof ApiError && (error.status >= 500 || error.status === 408))
}

async function book(slug: string, body: BookingPayload, version: string | null) {
  const requestId = crypto.randomUUID?.()
  const headers = new Headers()
  if (requestId) headers.set('Idempotency-Key', requestId)
  const send = () => request(
    '/calendar/' + encodeURIComponent(slug) + '/book', parseBookingCreated,
    { method: 'POST', headers, body: JSON.stringify(body) },
  )

  try {
    return await send()
  } catch (error) {
    if (!isUncertainResult(error) || !requestId || sessionVersion(PRINCIPAL_ROLE.client) !== version) throw error
    // A failed replay cannot tell us whether the original transaction committed.
    return send().catch(() => { throw error })
  }
}

export const api = {
  adminRegister: (body: AdminRegistrationPayload) => request(
    '/auth/admin/register', parseAdminSession, { method: 'POST', body: JSON.stringify(body) },
  ),
  adminLogin: (body: PhoneLoginPayload) => request(
    '/auth/admin/login', parseAdminSession, { method: 'POST', body: JSON.stringify(body) },
  ),
  adminMe: () => request('/admin/me', parseAdminMe, {}, PRINCIPAL_ROLE.admin),
  adminSchedule: (body: Schedule) => request(
    '/admin/schedule', parseAdminSchedule, { method: 'PUT', body: JSON.stringify(body) }, PRINCIPAL_ROLE.admin,
  ),
  adminLogout: () => request('/admin/logout', parseMessage, { method: 'POST' }, PRINCIPAL_ROLE.admin),
  getCalendar: (slug: string) => request(
    `/calendar/${encodeURIComponent(slug)}`, parsePublicCalendar,
  ),
  book,
  clientLogin: (body: ClientLoginPayload) => request(
    '/auth/client/login', parseClientMe, { method: 'POST', body: JSON.stringify(body) },
  ),
  clientMe: () => request('/client/me', parseClientMe, {}, PRINCIPAL_ROLE.client),
  clientBookings: () => request('/client/bookings', parseClientBookings, {}, PRINCIPAL_ROLE.client),
  cancelBooking: (id: string) => request(
    `/client/bookings/${encodeURIComponent(id)}/cancel`, parseMessage,
    { method: 'POST' }, PRINCIPAL_ROLE.client,
  ),
  clientLogout: () => request('/client/logout', parseMessage, { method: 'POST' }, PRINCIPAL_ROLE.client),
}
