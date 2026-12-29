import { expect, test } from '@playwright/test'

const client = { id: 'client', firstName: 'Елена', lastName: 'Смирнова', phone: '+79001234567' }
const admin = { id: 'admin', firstName: 'Анна', lastName: 'Иванова', phone: '+79000000000', businessName: null, calendarSlug: 'demo' }

for (const role of ['client', 'admin'] as const) {
  test(`${role} keeps their session and can retry a temporary server failure`, async ({ page }) => {
    let available = false
    await page.addInitScript((fixtureRole) => localStorage.setItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`, '3'), role)
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname
      if (!path.startsWith('/api/')) return route.continue()
      if (path === `/api/${role}/me`) {
        return available
          ? route.fulfill({ json: role === 'client' ? { client } : { admin, schedule: null } })
          : route.fulfill({ status: 503, json: { error: { code: 'TEMPORARY', message: 'Сервис временно недоступен.' } } })
      }
      return route.fulfill({ json: { bookings: [] } })
    })

    await page.goto(role === 'client' ? '/client' : '/admin/dashboard')
    await expect(page.getByRole('alert')).toContainText('Сервис временно недоступен.')
    expect(await page.evaluate((fixtureRole) => localStorage.getItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`), role)).toBe('3')
    available = true
    await page.getByRole('button', { name: 'Повторить' }).click()
    await expect(page.locator(role === 'client' ? '.client-cabinet-page' : '.terminal-dashboard')).toBeVisible()
  })

  test(`${role} is signed out only when the session is rejected`, async ({ page }) => {
    await page.addInitScript((fixtureRole) => localStorage.setItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`, '4'), role)
    await page.route('**/api/**', route => new URL(route.request().url()).pathname.startsWith('/api/')
      ? route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED', message: 'Войдите в аккаунт.' } } })
      : route.continue())
    await page.goto(role === 'client' ? '/client' : '/admin/dashboard')
    await expect(page.locator(role === 'client' ? '#login-phone' : '#admin-phone')).toBeVisible()
    expect(await page.evaluate((fixtureRole) => localStorage.getItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`), role)).toBeNull()
  })
}

test('a network interruption keeps the client session available for retry', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
  await page.route('**/api/**', route => new URL(route.request().url()).pathname.startsWith('/api/')
    ? route.abort('failed')
    : route.continue())
  await page.goto('/client')
  await expect(page.getByRole('button', { name: 'Повторить' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('booking_change_Client'))).toBe('3')
})

test('a booking-list failure after login offers a retry instead of an empty list', async ({ page }) => {
  let available = false
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    if (path === '/api/auth/client/login') return route.fulfill({ json: { client } })
    if (path === '/api/client/bookings') {
      return available
        ? route.fulfill({ json: { bookings: [] } })
        : route.fulfill({ status: 503, json: { error: { code: 'TEMPORARY', message: 'Записи временно недоступны.' } } })
    }
    return route.continue()
  })
  await page.goto('/client')
  await page.locator('#login-phone').fill('9001234567')
  await page.locator('.client-login-card button[type="submit"]').click()
  await page.locator('.otp-digit-group input').first().fill('0000')
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
  await expect(page.getByRole('alert')).toContainText('Записи временно недоступны.')
  await expect(page.getByText('Пока нет записей')).toHaveCount(0)
  available = true
  await page.getByRole('button', { name: 'Обновить список' }).click()
  await expect(page.getByText('Пока нет записей')).toBeVisible()
})

const booking = { id: 'booking-test', date: '2027-01-04', startTime: '10:00', status: 'Confirmed', adminName: 'Анна Иванова', businessName: null }

test('an open cabinet refreshes at the start and end of a visit without using the browser timezone', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
  await page.route('**/api/client/me', (route) => route.fulfill({ json: { client } }))
  let status = 'Confirmed'
  await page.route('**/api/client/bookings', (route) => {
    return route.fulfill({ json: { bookings: [{ ...booking, status, refreshAfterSeconds: status === 'Past' ? null : 60 }] } })
  })
  await page.clock.install()
  await page.goto('/client')
  await expect(page.getByRole('button', { name: 'Отменить запись' })).toBeVisible()
  status = 'InProgress'
  await page.clock.fastForward(61_000)
  await expect(page.locator('.booking-status')).toHaveText('Идёт сейчас')
  await expect(page.getByRole('button', { name: 'Отменить запись' })).toHaveCount(0)
  status = 'Past'
  await page.clock.fastForward(61_000)
  await expect(page.locator('.booking-status')).toHaveText('Прошла')
})

async function openClientWithBooking(page: import('@playwright/test').Page, cancelResult: 'success' | 'network' | 'unauthorized') {
  let cancelled = false
  let refreshAvailable = false
  await page.addInitScript(() => localStorage.setItem('booking_change_Client', '3'))
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ json: { client } })
    if (path === '/api/client/bookings') {
      if (cancelled && !refreshAvailable) return route.fulfill({ status: 503, json: { error: { code: 'TEMPORARY', message: 'Сервис недоступен.' } } })
      return route.fulfill({ json: { bookings: [{ ...booking, status: cancelled ? 'Cancelled' : 'Confirmed' }] } })
    }
    if (path.endsWith('/cancel')) {
      if (cancelResult === 'unauthorized') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED', message: 'Войдите в аккаунт.' } } })
      cancelled = true
      return cancelResult === 'network' ? route.abort('failed') : route.fulfill({ json: { message: 'Запись отменена.' } })
    }
    return route.continue()
  })
  await page.goto('/client')
  await expect(page.locator('.client-booking-item')).toBeVisible()
  await page.getByRole('button', { name: 'Отменить запись' }).click()
  await page.getByRole('button', { name: 'Да', exact: true }).click()
  return () => { refreshAvailable = true }
}

test('confirmed cancellation remains visible when refreshing the list fails', async ({ page }) => {
  const allowRefresh = await openClientWithBooking(page, 'success')
  await expect(page.getByRole('alert')).toContainText('Запись отменена, но список не удалось обновить.')
  await expect(page.locator('.client-booking-item')).toContainText('Отменена')
  await expect(page.getByRole('button', { name: 'Да', exact: true })).toHaveCount(0)
  allowRefresh()
  await page.getByRole('button', { name: 'Обновить список' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.client-booking-item')).toContainText('Отменена')
})

test('an uncertain cancellation is resolved by refreshing rather than resubmitting', async ({ page }) => {
  const allowRefresh = await openClientWithBooking(page, 'network')
  await expect(page.getByRole('alert')).toContainText('Не удалось подтвердить отмену.')
  await expect(page.locator('.client-booking-item')).toContainText('Подтверждена')
  allowRefresh()
  await page.getByRole('button', { name: 'Обновить список' }).click()
  await expect(page.locator('.client-booking-item')).toContainText('Отменена')
})

test('a session rejected during cancellation returns the client to login', async ({ page }) => {
  await openClientWithBooking(page, 'unauthorized')
  await expect(page.getByRole('status')).toContainText('Сессия истекла. Войдите снова.')
  await expect(page.locator('#login-phone')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('booking_change_Client'))).toBeNull()
})

test('a session rejected while saving a schedule returns the administrator to login', async ({ page }) => {
  const schedule = { workingDays: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '18:00', format: 'Individual', maxParticipants: 1 }
  await page.addInitScript(() => localStorage.setItem('booking_change_Admin', '3'))
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/admin/me') return route.fulfill({ json: { admin, schedule } })
    if (path === '/api/admin/schedule') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED', message: 'Войдите в аккаунт.' } } })
    return route.continue()
  })
  await page.goto('/admin/dashboard')
  await page.getByRole('button', { name: 'Сохранить расписание' }).click()
  await expect(page).toHaveURL(/\/admin\?mode=login/)
  await expect(page.getByRole('status')).toContainText('Сессия истекла. Войдите снова.')
  expect(await page.evaluate(() => localStorage.getItem('booking_change_Admin'))).toBeNull()
})

test('a session rejected while booking keeps the form and requests confirmation again', async ({ page }) => {
  const calendar = {
    admin: { name: 'Анна Мастер', businessName: null },
    schedule: { workingDays: [1], startTime: '09:00', endTime: '18:00', format: 'Individual', maxParticipants: 1, slotDurationMinutes: 60 },
    slots: [{ date: '2027-01-04', startTime: '10:00', available: 1, capacity: 1 }],
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    if (path === '/api/auth/client/login') return route.fulfill({ json: { client } })
    if (path === '/api/calendar/demo/book') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED', message: 'Войдите в аккаунт.' } } })
    if (path === '/api/calendar/demo') return route.fulfill({ json: calendar })
    return route.continue()
  })
  await page.goto('/c/demo')
  await page.locator('.calendar-slot').first().click()
  await page.locator('#client-phone').fill('9001234567')
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await page.locator('.otp-digit-group input').first().fill('0000')
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
  await expect(page.getByRole('alert')).toContainText('Сессия истекла. Подтвердите номер ещё раз.')
  await expect(page.locator('#client-phone')).toHaveValue('+7 (900) 123-45-67')
  expect(await page.evaluate(() => localStorage.getItem('booking_change_Client'))).toBeNull()
})

for (const role of ['client', 'admin'] as const) {
  test(`a late ${role} 401 preserves a newer session`, async ({ page, context }) => {
    let release!: () => void
    let started!: () => void
    const pending = new Promise<void>((resolve) => { release = resolve })
    let isNew = false
  const requestStarted = new Promise<void>((resolve) => { started = resolve })
    await page.addInitScript((fixtureRole) => localStorage.setItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`, '1'), role)
    await page.route('**/api/**', async (route) => {
      const path = new URL(route.request().url()).pathname
      if (!path.startsWith('/api/')) return route.continue()

      if (path === '/api/client/me') return route.fulfill({ json: { client: { ...client, firstName: isNew ? 'Новая' : client.firstName } } })
      if (path === '/api/client/bookings') return route.fulfill({ json: { bookings: [booking] } })
      if (path === '/api/admin/me') return route.fulfill({ json: { admin: { ...admin, firstName: isNew ? 'Новая' : admin.firstName }, schedule: { workingDays: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '18:00', format: 'Individual', maxParticipants: 1 } } })
      if (path.endsWith('/cancel') || path === '/api/admin/schedule') {
        started()
        await pending
        return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED', message: 'Войдите в аккаунт.' } } })
      }
      return route.continue()
    })
    await page.goto(role === 'client' ? '/client' : '/admin/dashboard')
    const other = await context.newPage()
    await other.goto('/')
    if (role === 'client') {
      await page.getByRole('button', { name: 'Отменить запись' }).click()
      await page.getByRole('button', { name: 'Да', exact: true }).click()
    } else {
      await page.getByRole('button', { name: 'Сохранить расписание' }).click()
    }
    await requestStarted
    isNew = true
    await other.evaluate((fixtureRole) => localStorage.setItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`, '2'), role)
    await expect(page.getByText(role === 'client' ? 'Новая Смирнова' : 'Новая Иванова')).toBeVisible()
    const oldResponse = page.waitForResponse((response) => response.status() === 401 && (response.url().endsWith('/cancel') || response.url().endsWith('/admin/schedule')))
    release()
    await oldResponse
    await expect.poll(() => page.evaluate((fixtureRole) => localStorage.getItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`), role)).toBe('2')
    await expect(page.getByText(role === 'client' ? 'Новая Смирнова' : 'Новая Иванова')).toBeVisible()
  })
}
