import { expect, test, type Page } from '@playwright/test'

const client = { id: 'client', firstName: 'Елена', lastName: 'Смирнова', phone: '+79001234567' }
const calendar = {
  admin: { name: 'Анна Мастер', businessName: null },
  schedule: { workingDays: [1], startTime: '09:00', endTime: '18:00', format: 'Individual', maxParticipants: 1, slotDurationMinutes: 60 },
  slots: [{ date: '2027-01-04', startTime: '10:00', available: 1, capacity: 1 }],
}

async function openCalendar(page: Page) {
  await page.goto('/c/demo')
  await page.locator('.calendar-slot').first().click()
}

test('a signed-in client books directly and sees no desktop close button', async ({ page }) => {
  const requests: string[] = []
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    requests.push(path)
    if (path === '/api/client/me') return route.fulfill({ json: { client } })
    if (path === '/api/calendar/demo/book') {
      expect(route.request().headers().authorization).toBeUndefined()
      expect(route.request().postDataJSON()).toEqual({ date: '2027-01-04', startTime: '10:00' })
      return route.fulfill({ json: { booking: { id: 'booking', date: '2027-01-04', startTime: '10:00', status: 'Confirmed' }, message: 'Запись создана.' } })
    }
    return route.fulfill({ json: calendar })
  })
  await openCalendar(page)
  await expect(page.getByText('Елена Смирнова')).toBeVisible()
  await expect(page.locator('#client-first-name, #client-last-name, #client-phone')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Закрыть форму' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await expect(page.locator('.calendar-success-card')).toBeVisible()
  await expect(page.locator('.otp-dialog')).toBeHidden()
  expect(requests).not.toContain('/api/auth/client/login')
})

test('the mobile form closes and can be reopened without losing the selected slot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/calendar/**', (route) => route.fulfill({ json: calendar }))
  await openCalendar(page)
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByRole('dialog', { name: 'Подтверждение записи' })).toBeVisible()
  await page.getByRole('button', { name: 'Закрыть форму' }).click()
  await expect(page.getByRole('dialog', { name: 'Подтверждение записи' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByRole('dialog', { name: 'Подтверждение записи' })).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByRole('button', { name: 'Закрыть форму' })).toHaveCount(0)
  await expect(page.locator('.booking-form-panel')).toBeVisible()
})

test('a temporary profile error preserves the session and allows retry', async ({ page }) => {
  let available = false
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return available
      ? route.fulfill({ json: { client } })
      : route.fulfill({ status: 503, json: { error: { message: 'Временно недоступно.' } } })
    return route.fulfill({ json: calendar })
  })
  await openCalendar(page)
  await expect(page.getByText('Не удалось загрузить данные клиента.')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('booking_change_Client'))).toBe('3')
  available = true
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByText('Елена Смирнова')).toBeVisible()
})

for (const stage of ['profile', 'booking'] as const) {
  test(`expired session at ${stage} asks the client to sign in again`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => localStorage.setItem('booking_change_Client', '4'))
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      if (!path.startsWith('/api/')) return route.continue()
      if ((stage === 'profile' && path === '/api/client/me') || (stage === 'booking' && path === '/api/calendar/demo/book')) {
        return route.fulfill({ status: 401, json: { error: { message: 'Сессия истекла.' } } })
      }
      if (path === '/api/client/me') return route.fulfill({ json: { client } })
      return route.fulfill({ json: calendar })
    })
    await openCalendar(page)
    if (stage === 'booking') {
      await expect(page.getByText('Елена Смирнова')).toBeVisible()
      await page.getByRole('button', { name: 'Подтвердить запись' }).click()
    }
    await expect(page.getByRole('alert')).toContainText('Сессия истекла')
    await expect(page.locator('#client-phone')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('booking_change_Client'))).toBeNull()
  })
}

test('a late 401 cannot remove a newer session from another tab', async ({ page, context }) => {
  let release!: () => void
  let started!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  let isNew = false
  const requestStarted = new Promise<void>((resolve) => { started = resolve })
  const otherClient = { ...client, firstName: 'Новый', lastName: 'Клиент' }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '1'))
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ json: { client: isNew ? otherClient : client } })
    if (path === '/api/calendar/demo/book') {
      expect(route.request().headers().authorization).toBeUndefined()
      started()
      await pending
      return route.fulfill({ status: 401, json: { error: { message: 'Сессия истекла.' } } })
    }
    return route.fulfill({ json: calendar })
  })
  await openCalendar(page)
  await expect(page.getByText('Елена Смирнова')).toBeVisible()
  const other = await context.newPage()
  await other.goto('/')
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await requestStarted
    isNew = true
  await other.evaluate(() => localStorage.setItem('booking_change_Client', '2'))
  await expect(page.getByText('Новый Клиент')).toBeVisible()
  release()
  await expect(page.getByRole('alert')).toContainText('Сессия изменилась')
  expect(await page.evaluate(() => localStorage.getItem('booking_change_Client'))).toBe('2')
  await expect(page.getByText('Новый Клиент')).toBeVisible()
})

for (const failure of ['network', 'server', 'invalid-response'] as const) {
  test(`uncertain booking after ${failure} asks the client to check their bookings`, async ({ page }) => {
    const attempts: string[] = []
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      if (!path.startsWith('/api/')) return route.continue()
      if (path === '/api/client/me') return route.fulfill({ json: { client } })
      if (path === '/api/calendar/demo/book') {
        attempts.push(route.request().headers()['idempotency-key'])
        if (failure === 'network') return route.abort('failed')
        if (failure === 'server') return route.fulfill({ status: 503, json: { error: { message: 'Временно недоступно.' } } })
        return route.fulfill({ status: 201, body: '{invalid' })
      }
      return route.fulfill({ json: calendar })
    })
    await openCalendar(page)
    await expect(page.getByText('Елена Смирнова')).toBeVisible()
    await page.getByRole('button', { name: 'Подтвердить запись' }).click()
    await expect(page.getByText('Не удалось подтвердить результат')).toBeVisible()
    await expect(page.locator('.calendar-success-card').getByRole('link', { name: 'Мои записи' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Подтвердить запись' })).toHaveCount(0)
    expect(attempts).toHaveLength(2)
    expect(attempts[0]).toBeTruthy()
    expect(attempts[1]).toBe(attempts[0])
  })
}

test('a calendar conflict disables the newly occupied slot and clears the stale selection', async ({ page }) => {
  let full = false
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ json: { client } })
    if (path === '/api/calendar/demo/book') {
      full = true
      return route.fulfill({ status: 409, json: { error: { code: 'SLOT_FULL', message: 'Свободных мест нет.' } } })
    }
    return route.fulfill({ json: { ...calendar, slots: [{ ...calendar.slots[0], available: full ? 0 : 1 }] } })
  })
  await openCalendar(page)
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await expect(page.locator('.calendar-slot')).toBeDisabled()
  await expect(page.getByRole('alert')).toHaveText('Свободных мест нет.')
  await expect(page.getByRole('button', { name: 'Подтвердить запись' })).toHaveCount(0)
})

test('a returning guest books with phone and code without supplying a name', async ({ page }) => {
  const logins: unknown[] = []
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    if (path === '/api/auth/client/login') {
      logins.push(route.request().postDataJSON())
      return route.fulfill({ json: { client } })
    }
    if (path === '/api/calendar/demo/book') return route.fulfill({ json: { booking: { id: 'booking', date: '2027-01-04', startTime: '10:00', status: 'Confirmed' }, message: 'Запись создана.' } })
    return route.fulfill({ json: calendar })
  })
  await openCalendar(page)
  await expect(page.locator('#client-first-name, #client-last-name')).toHaveCount(0)
  await page.locator('#client-phone').fill('9001234567')
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await page.locator('.otp-digit-group input').first().fill('0000')
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
  await expect(page.locator('.calendar-success-card')).toBeVisible()
  expect(logins).toEqual([{ phone: '+7 (900) 123-45-67', otp: '0000' }])
})

test('a new guest supplies a name only after the code is checked', async ({ page }) => {
  const logins: Record<string, unknown>[] = []
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    if (path === '/api/auth/client/login') {
      const body = route.request().postDataJSON()
      logins.push(body)
      return body.firstName
        ? route.fulfill({ json: { client } })
        : route.fulfill({ status: 422, json: { error: { code: 'CLIENT_NAME_REQUIRED', message: 'Укажите имя.' } } })
    }
    if (path === '/api/calendar/demo/book') return route.fulfill({ json: { booking: { id: 'booking', date: '2027-01-04', startTime: '10:00', status: 'Confirmed' }, message: 'Запись создана.' } })
    return route.fulfill({ json: calendar })
  })
  await openCalendar(page)
  await page.locator('#client-phone').fill('9001234567')
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await page.locator('.otp-digit-group input').first().fill('0000')
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
  await expect(page.locator('#client-first-name')).toBeFocused()
  await page.locator('#client-first-name').fill('Елена')
  await page.locator('#client-last-name').fill('Смирнова')
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
  await expect(page.locator('.calendar-success-card')).toBeVisible()
  expect(logins).toEqual([
    { phone: '+7 (900) 123-45-67', otp: '0000' },
    { phone: '+7 (900) 123-45-67', otp: '0000', firstName: 'Елена', lastName: 'Смирнова' },
  ])
})
