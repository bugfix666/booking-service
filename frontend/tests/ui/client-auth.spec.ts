import { expect, test, type Page } from '@playwright/test'

const client = { id: 'client', firstName: 'Елена', lastName: 'Смирнова', phone: '+79001234567' }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/client/me', route => route.fulfill({ status: 401, json: {} }))
})

async function openClientLogin(page: Page) {
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/client')
  await page.locator('#login-phone').fill('9001234567')
  await page.locator('.client-login-card button[type="submit"]').click()
  await expect(page.locator('.otp-dialog')).toBeVisible()
}

async function enterCode(page: Page, code: string) {
  await page.locator('.otp-digit-group input').first().fill(code)
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
}

test('phone input is masked while typing without losing the first digit', async ({ page }) => {
  await page.goto('/client')
  const phone = page.locator('#login-phone')
  await phone.pressSequentially('9001234567', { delay: 25 })
  await expect(phone).toHaveValue('+7 (900) 123-45-67')
  await phone.press('Backspace')
  await expect(phone).toHaveValue('+7 (900) 123-45-6')

  await phone.fill('')
  await phone.pressSequentially('+78123456789', { delay: 25 })
  await expect(phone).toHaveValue('+7 (812) 345-67-89')

  await phone.fill('')
  await phone.pressSequentially('89991234567', { delay: 25 })
  await expect(phone).toHaveValue('8 (999) 123-45-67')
  await phone.blur()
  await expect(phone).toHaveValue('+7 (999) 123-45-67')

  await phone.fill('')
  await phone.pressSequentially('8123456789', { delay: 25 })
  await expect(phone).toHaveValue('8 (123) 456-78-9')
  await phone.blur()
  await expect(phone).toHaveValue('+7 (812) 345-67-89')

  await phone.fill('')
  await phone.pressSequentially('00442079460958', { delay: 25 })
  await expect(phone).toHaveValue('00442079460958')
  await phone.blur()
  await expect(phone).toHaveValue('00442079460958')
})

for (const [path, phoneId] of [['/client', '#login-phone'], ['/admin?mode=login', '#admin-phone']] as const) {
  test(`incomplete phone is explained before code entry on ${path}`, async ({ page }) => {
    await page.goto(path)
    await page.locator(phoneId).fill('900')
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Укажите полный номер телефона.')
    await expect(page.locator(phoneId)).toHaveAttribute('aria-invalid', 'true')
    await expect(page.locator('.otp-dialog')).toBeHidden()
    await page.locator(phoneId).fill('9001234567')
    await expect(page.getByText('Укажите полный номер телефона.')).toHaveCount(0)
    await page.getByRole('button', { name: 'Продолжить', exact: true }).click()
    await expect(page.locator('.otp-dialog')).toBeVisible()
  })
}

test('administrator registration validates the phone before showing the code dialog', async ({ page }) => {
  await page.goto('/admin')
  await page.locator('#admin-first-name').fill('Анна')
  await page.locator('#admin-last-name').fill('Мастер')
  await page.locator('#admin-phone').fill('900')
  await page.getByRole('button', { name: 'Создать аккаунт' }).click()
  await expect(page.getByRole('alert')).toHaveText('Укажите полный номер телефона.')
  await expect(page.locator('.otp-dialog')).toBeHidden()
})

test('booking validates the phone before showing the code dialog', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.route('**/api/calendar/**', (route) => route.fulfill({ json: {
    admin: { name: 'Анна Мастер', businessName: null },
    schedule: { workingDays: [1], startTime: '09:00', endTime: '18:00', format: 'Individual', maxParticipants: 1, slotDurationMinutes: 60 },
    slots: [{ date: '2027-01-04', startTime: '10:00', available: 1, capacity: 1 }],
  } }))
  await page.goto('/c/demo')
  await page.locator('.calendar-slot').first().click()
  await page.locator('#client-phone').fill('900')
  await page.getByRole('button', { name: 'Подтвердить запись' }).click()
  await expect(page.getByRole('alert')).toHaveText('Укажите полный номер телефона.')
  await expect(page.locator('.otp-dialog')).toBeHidden()
})

test('returning client signs in with phone and code without name fields', async ({ page }) => {
  const requests: Record<string, unknown>[] = []
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    if (path === '/api/auth/client/login') {
      requests.push(route.request().postDataJSON())
      return route.fulfill({ json: { client } })
    }
    return route.fulfill({ json: { bookings: [] } })
  })

  await openClientLogin(page)
  await expect(page.locator('#login-first-name, #login-last-name')).toHaveCount(0)
  await enterCode(page, '0000')
  await expect(page.locator('.client-cabinet-page')).toBeVisible()
  expect(requests).toEqual([{ phone: '+7 (900) 123-45-67', otp: '0000' }])
})

test('new client provides a name only after code verification, without re-entering it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const requests: Record<string, unknown>[] = []
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    if (path === '/api/auth/client/login') {
      const request = route.request().postDataJSON()
      requests.push(request)
      if (request.otp !== '0000') {
        return route.fulfill({ status: 422, json: { error: { code: 'INVALID_OTP', message: 'Неверный код подтверждения.' } } })
      }
      if (!request.firstName || !request.lastName) {
        return route.fulfill({ status: 422, json: { error: { code: 'CLIENT_NAME_REQUIRED', message: 'При первом входе укажите имя и фамилию.' } } })
      }
      return route.fulfill({ json: { client } })
    }
    return route.fulfill({ json: { bookings: [] } })
  })

  await openClientLogin(page)
  await enterCode(page, '1111')
  await expect(page.getByText('Неверный код подтверждения.')).toBeVisible()
  await expect(page.locator('#login-first-name')).toHaveCount(0)

  await enterCode(page, '0000')
  await expect(page.getByText('Это первый вход с этим номером.', { exact: false })).toBeVisible()
  await expect(page.locator('#login-first-name')).toBeFocused()
  await expect(page.locator('.otp-digit-group input')).toHaveCount(4)
  for (const input of await page.locator('.otp-digit-group input').all()) await expect(input).toHaveValue('0')
  const dialog = await page.locator('.otp-dialog').boundingBox()
  expect(dialog).not.toBeNull()
  expect(dialog!.y).toBeGreaterThanOrEqual(0)
  expect(dialog!.y + dialog!.height).toBeLessThanOrEqual(568)

  await page.locator('#login-first-name').fill(' Елена ')
  await page.locator('#login-last-name').fill(' Смирнова ')
  await page.getByRole('button', { name: 'Подтвердить и продолжить' }).click()
  await expect(page.locator('.client-cabinet-page')).toBeVisible()
  expect(requests).toHaveLength(3)
  expect(requests[1]).toEqual({ phone: '+7 (900) 123-45-67', otp: '0000' })
  expect(requests[2]).toEqual({ phone: '+7 (900) 123-45-67', otp: '0000', firstName: 'Елена', lastName: 'Смирнова' })
})

test('changing the phone discards the first-login name step and entered code', async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/client/me') return route.fulfill({ status: 401, json: { error: { code: 'UNAUTHENTICATED' } } })
    return route.fulfill({ status: 422, json: { error: { code: 'CLIENT_NAME_REQUIRED', message: 'При первом входе укажите имя и фамилию.' } } })
  })

  await openClientLogin(page)
  await enterCode(page, '0000')
  await page.locator('#login-first-name').fill('Елена')
  await page.getByRole('button', { name: 'Изменить номер телефона' }).click()
  await page.locator('#login-phone').fill('9001234568')
  await page.locator('.client-login-card button[type="submit"]').click()
  await expect(page.locator('.otp-dialog')).toBeVisible()
  await expect(page.locator('#login-first-name')).toHaveCount(0)
  for (const input of await page.locator('.otp-digit-group input').all()) await expect(input).toHaveValue('')
})
