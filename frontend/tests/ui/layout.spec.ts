import { expect, test, type Locator, type Page } from '@playwright/test'

const schedule = { workingDays: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '18:00', format: 'Group', maxParticipants: 4 }
const admin = { id: 'admin', firstName: 'Анна', lastName: 'Иванова', phone: '+79000000000', businessName: 'Студия красоты', calendarSlug: 'demo' }
const client = { id: 'client', firstName: 'Елена', lastName: 'Смирнова', phone: '+79000000001' }
const dates = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11']
const slots = dates.flatMap((date) => Array.from({ length: 12 }, (_, hour) => ({
  date, startTime: `${String(hour + 8).padStart(2, '0')}:00`, available: 2, capacity: 4,
})))
const bookings = [
  { id: 'one', date: dates[0], startTime: '10:00', status: 'Confirmed', adminName: 'Анна Иванова', businessName: 'Студия красоты' },
  { id: 'two', date: dates[1], startTime: '13:00', status: 'Cancelled', adminName: 'Мария Петрова', businessName: null },
]

async function installFixtures(
  page: Page,
  role?: 'admin' | 'client',
  options: { calendarDelayMs?: number; holdFontReadiness?: boolean; allSlotsUnavailable?: boolean; clientBookings?: typeof bookings } = {},
) {
  await page.addInitScript(({ fixtureRole, holdFontReadiness }) => {
    localStorage.clear()
    if (fixtureRole) localStorage.setItem(`booking_change_${fixtureRole === 'admin' ? 'Admin' : 'Client'}`, 'visual-fixture')
    if (holdFontReadiness) {
      let release!: () => void
      const ready = new Promise<void>((resolve) => { release = resolve })
      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: { ready },
      })
      ;(window as unknown as { releaseCalendarFonts: () => void }).releaseCalendarFonts = release
    }
  }, { fixtureRole: role, holdFontReadiness: options.holdFontReadiness ?? false })
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (!path.startsWith('/api/')) return route.continue()
    if (path.startsWith('/api/calendar/') && options.calendarDelayMs) {
      await new Promise((resolve) => setTimeout(resolve, options.calendarDelayMs))
    }
    let body: unknown = { message: 'Готово' }
    if (path === '/api/admin/me') body = { admin, schedule }
    if (path === '/api/client/me' && role !== 'client') return route.fulfill({ status: 401, json: {} })
    if (path === '/api/client/me') body = { client }
    if (path === '/api/client/bookings') body = { bookings: options.clientBookings ?? bookings }
    if (path.startsWith('/api/calendar/')) body = {
      admin: { name: 'Анна Иванова', businessName: 'Студия красоты' },
      schedule: { ...schedule, slotDurationMinutes: 60 },
      slots: options.allSlotsUnavailable ? slots.map((slot) => ({ ...slot, available: 0 })) : slots,
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
}

async function box(locator: Locator) {
  await expect(locator).toBeVisible()
  const bounds = await locator.boundingBox()
  expect(bounds).not.toBeNull()
  return bounds!
}

test('calendar sharing keeps an accessible copy icon and open button on one row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installFixtures(page, 'admin')
  await page.goto('/admin/dashboard')
  const actions = page.locator('.terminal-share-actions')
  const copy = actions.getByRole('button', { name: 'Скопировать ссылку' })
  const open = actions.getByRole('link', { name: 'Открыть календарь' })
  const copyBox = await box(copy)
  const openBox = await box(open)
  expect(copyBox.width).toBeLessThanOrEqual(44)
  expect(Math.abs(copyBox.y - openBox.y)).toBeLessThanOrEqual(1)
  await expect(open).toHaveAttribute('href', '/c/demo')
})

async function expectNoOverlaps(locator: Locator) {
  const boxes = await Promise.all((await locator.all()).map(box))
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
      expect(overlapX <= 1 || overlapY <= 1, `Elements ${i} and ${j} overlap`).toBeTruthy()
    }
  }
  return boxes
}

for (const width of [320, 390]) {
  test(`mobile home and schedule controls fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await installFixtures(page, 'admin')
    await page.goto('/')
    const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth)
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(viewportWidth + 1)
    const headerAction = await box(page.locator('.header-cta'))
    expect(headerAction.x + headerAction.width).toBeLessThanOrEqual(width - 8)

    await page.goto('/admin/dashboard')
    await expect(page.locator('.terminal-day')).toHaveCount(7)
    const days = await expectNoOverlaps(page.locator('.terminal-day'))
    for (const day of days) expect(day.width).toBeGreaterThanOrEqual(44)
    for (const trigger of await page.locator('.terminal-time-trigger').all()) {
      const parent = await box(trigger)
      const value = await box(trigger.locator('strong'))
      expect(value.x).toBeGreaterThanOrEqual(parent.x)
      expect(value.x + value.width).toBeLessThanOrEqual(parent.x + parent.width)
    }
    await page.locator('.terminal-time-trigger').first().click()
    const dialog = page.locator('.time-picker-dialog')
    await expect(dialog).toBeVisible()
    for (const input of await dialog.locator('.time-picker-stepper-controls input').all()) {
      const fits = await input.evaluate((element: HTMLInputElement) => {
        const style = getComputedStyle(element)
        const context = document.createElement('canvas').getContext('2d')!
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        return context.measureText(element.value).width <= element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      })
      expect(fits).toBeTruthy()
    }
  })
}

test('landing page stays readable, aligned and actionable on mobile and desktop', async ({ page }) => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 600 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/')
    const measurements = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      headingSize: parseFloat(getComputedStyle(document.querySelector('.hero-copy h1')!).fontSize),
      leadSize: parseFloat(getComputedStyle(document.querySelector('.hero-lead')!).fontSize),
    }))
    expect(measurements.scrollWidth).toBeLessThanOrEqual(measurements.viewportWidth + 1)
    expect(measurements.headingSize).toBeGreaterThanOrEqual(36)
    expect(measurements.leadSize).toBeGreaterThanOrEqual(16)
    const preview = await box(page.locator('.calendar-preview'))
    const note = await box(page.locator('.hero-note'))
    expect(note.y).toBeGreaterThanOrEqual(preview.y + preview.height - 1)
    await expect(page.getByRole('link', { name: /Создать расписание/ }).first()).toHaveAttribute('href', '/admin')
    await expect(page.getByRole('link', { name: 'Найти мои записи' })).toHaveAttribute('href', '/client')
  }
})

test('authentication routes use a balanced desktop layout and a centered mobile form', async ({ page }) => {
  const routes = ['/admin', '/admin?mode=login', '/client']

  await page.setViewportSize({ width: 1440, height: 900 })
  await installFixtures(page)
  for (const route of routes) {
    await page.goto(route)
    const aside = page.locator('.auth-aside')
    const panel = page.locator('.auth-panel')
    const card = page.locator('.auth-card')
    await expect(aside).toBeVisible()
    await expect(panel).toBeVisible()
    const panelBounds = await box(panel)
    const cardBounds = await box(card)
    const panelCenter = panelBounds.x + panelBounds.width / 2
    const cardCenter = cardBounds.x + cardBounds.width / 2
    expect(Math.abs(panelCenter - cardCenter)).toBeLessThanOrEqual(2)
    expect(cardBounds.width).toBeLessThanOrEqual(panelBounds.width - 32)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  for (const route of routes) {
    await page.goto(route)
    await expect(page.locator('.auth-aside')).toBeHidden()
    const cardBounds = await box(page.locator('.auth-card'))
    expect(cardBounds.x).toBeGreaterThanOrEqual(0)
    expect(cardBounds.x + cardBounds.width).toBeLessThanOrEqual(390)
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth).toBeLessThanOrEqual(391)
  }
})

test('administrator auth card geometry stays fixed when switching login and registration', async ({ page }) => {
  const viewports = [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 390, height: 568 },
    { width: 320, height: 568 },
  ]

  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await installFixtures(page)
    await page.goto('/admin')

    const card = page.locator('.auth-admin-card')
    const heading = page.locator('.auth-card-heading')
    const tabs = page.locator('.auth-tabs')
    const initialCard = await box(card)
    const initialHeading = await box(heading)
    const initialTabs = await box(tabs)

    await page.getByRole('button', { name: 'Вход', exact: true }).click()
    await expect(card).toHaveAttribute('data-mode', 'login')
    const loginCard = await box(card)
    const loginHeading = await box(heading)
    const loginTabs = await box(tabs)

    for (const [before, after] of [
      [initialCard, loginCard],
      [initialHeading, loginHeading],
      [initialTabs, loginTabs],
    ] as const) {
      expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
      expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1)
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1)
    }

    await page.getByRole('button', { name: 'Регистрация', exact: true }).click()
    await expect(card).toHaveAttribute('data-mode', 'register')
    const registerCard = await box(card)
    expect(Math.abs(registerCard.x - initialCard.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(registerCard.y - initialCard.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(registerCard.width - initialCard.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(registerCard.height - initialCard.height)).toBeLessThanOrEqual(1)
  }
})

test('desktop authentication fields align with the primary action', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installFixtures(page)
  for (const route of ['/admin', '/admin?mode=login', '/client']) {
    await page.goto(route)
    const form = page.locator('main form').first()
    const action = await box(form.locator('button[type=submit]'))
    for (const field of await form.locator(':scope > .field').all()) {
      const bounds = await box(field)
      expect(Math.abs(bounds.x - action.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(bounds.width - action.width)).toBeLessThanOrEqual(1)
    }
  }
})

test('phone verification remains usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await installFixtures(page)
  await page.goto('/admin?mode=login')
  await page.locator('#admin-phone').fill('9001234567')
  await page.locator('.auth-card button[type=submit]').click()
  const dialog = page.locator('.otp-dialog')
  await expect(dialog).toBeVisible()
  const bounds = await box(dialog)
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320)
  const digits = await expectNoOverlaps(dialog.locator('.otp-digit-group input'))
  expect(digits).toHaveLength(4)
  for (const digit of digits) {
    expect(digit.x).toBeGreaterThanOrEqual(bounds.x)
    expect(digit.x + digit.width).toBeLessThanOrEqual(bounds.x + bounds.width)
  }
})

test('short tablet calendar shows clickable slots without overlap or clipping', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 })
  await installFixtures(page)
  await page.goto('/c/demo')
  const tiles = page.locator('.calendar-slot')
  await expect(tiles).toHaveCount(6)
  const bounds = await expectNoOverlaps(tiles)
  const board = await box(page.locator('.calendar-board'))
  for (const tile of bounds) {
    expect(tile.height).toBeGreaterThanOrEqual(44)
    expect(tile.y + tile.height).toBeLessThanOrEqual(board.y + board.height - 1)
    expect(tile.y + tile.height).toBeLessThanOrEqual(600)
  }
  await page.getByRole('button', { name: 'Следующее время' }).click()
  await expect(tiles.first()).toContainText('14:00')
  await tiles.first().click()
  const formPanel = page.locator('.booking-form-panel')
  const panelBounds = await box(formPanel)
  const submit = await box(formPanel.getByRole('button', { name: 'Подтвердить запись' }))
  expect(submit.y + submit.height).toBeLessThanOrEqual(panelBounds.y + panelBounds.height - 1)
  expect(submit.y + submit.height).toBeLessThanOrEqual(600)
})

test('fully booked calendar opens on a date with disabled slots instead of an empty time area', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await installFixtures(page, undefined, { allSlotsUnavailable: true })
  await page.goto('/c/demo')

  await expect(page.locator('.calendar-date-option.active')).toHaveCount(1)
  await expect(page.locator('.calendar-slot')).toHaveCount(12)
  await expect(page.locator('.calendar-slot:disabled')).toHaveCount(12)
  await expect(page.locator('.calendar-time-heading')).toContainText('0 свободно')
  await expect(page.locator('.calendar-legend-free')).toHaveCount(0)
})

test('tablet booking uses a bottom action and drawer instead of an empty sidebar', async ({ page }) => {
  for (const viewport of [
    { width: 900, height: 800 },
    { width: 768, height: 1024 },
    { width: 641, height: 800 },
  ]) {
    await page.setViewportSize(viewport)
    await installFixtures(page)
    await page.goto('/c/demo')

    const aside = page.locator('.booking-aside')
    const board = page.locator('.calendar-board')
    await expect(board).toBeVisible()
    await expect(aside).toBeHidden()

    const pageMetrics = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }))
    expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.viewportWidth + 1)

    await page.locator('.calendar-slot:not(:disabled)').first().click()
    const dock = page.locator('.calendar-mobile-dock')
    await expect(dock).toBeVisible()
    await dock.getByRole('button', { name: /Продолжить/ }).click()
    await expect(aside).toBeVisible()
    await expect(aside).toHaveAttribute('role', 'dialog')

    const panel = await box(page.locator('.booking-form-panel'))
    expect(panel.x).toBeGreaterThanOrEqual(0)
    expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width + 1)
    expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height + 1)
    await expect(page.locator('#client-phone')).toBeVisible()
  }
})

test('short narrow calendar keeps pagination, slots and booking action visible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await installFixtures(page)
  await page.goto('/c/demo')
  await expect(page.locator('.calendar-page-skeleton')).toHaveCount(0)
  const dateTiles = page.locator('.calendar-date-option')
  await expect(dateTiles).toHaveCount(7)
  const dateBounds = await expectNoOverlaps(dateTiles)
  for (const date of dateBounds) expect(date.width).toBeGreaterThanOrEqual(33)

  const tiles = page.locator('.calendar-slot')
  await expect(tiles).toHaveCount(3)
  await tiles.first().click()
  const bounds = await expectNoOverlaps(tiles)
  const board = await box(page.locator('.calendar-board'))
  for (const tile of bounds) {
    expect(tile.height).toBeGreaterThanOrEqual(44)
    expect(tile.y + tile.height).toBeLessThanOrEqual(board.y + board.height - 1)
  }
  const next = await box(page.getByRole('button', { name: 'Следующее время' }))
  expect(next.x + next.width).toBeLessThanOrEqual(320)
  const dockAction = page.locator('.calendar-mobile-dock button')
  const dock = await box(page.locator('.calendar-mobile-dock'))
  const selectedTile = await box(page.locator('.calendar-slot[aria-pressed="true"]'))
  expect(selectedTile.y + selectedTile.height).toBeLessThanOrEqual(dock.y + 1)
  const dockButton = await box(dockAction)
  expect(dockButton.y + dockButton.height).toBeLessThanOrEqual(568)
  await dockAction.click()
  const formPanel = page.locator('.booking-form-panel')
  const formBounds = await box(formPanel)
  expect(formBounds.x).toBeGreaterThanOrEqual(0)
  expect(formBounds.x + formBounds.width).toBeLessThanOrEqual(320)
  await expect(formPanel.locator('#client-phone')).toBeVisible()
})

test('client cabinet keeps its width, spacing and scroll when filters change', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 568 })
  await installFixtures(page, 'client', { clientBookings: [
    ...bookings,
    { ...bookings[0], id: 'three' },
    { ...bookings[0], id: 'four' },
  ] })
  await page.goto('/client')
  const cabinet = page.locator('.client-cabinet-page')
  const panel = page.locator('.client-bookings-panel')
  await expect(page.locator('.client-booking-item')).toHaveCount(3)
  const dimensions = () => panel.evaluate((element) => ({ width: element.clientWidth, height: element.clientHeight }))
  const initial = await dimensions()
  for (const name of ['Активные', 'Отменены', 'Все']) {
    await page.getByRole('tab', { name: new RegExp(name) }).click()
    expect(await dimensions()).toEqual(initial)
  }
  const metrics = await cabinet.evaluate((element) => ({
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight)
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  await cabinet.evaluate((element) => { element.scrollTop = element.scrollHeight })
  expect(await cabinet.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  await expect(page.locator('.client-footer-note')).toBeInViewport()
})

test('client header and content stay on the same grid at each viewport and filter', async ({ page }) => {
  await installFixtures(page, 'client', { clientBookings: [
    ...bookings,
    { ...bookings[0], id: 'three' },
    { ...bookings[0], id: 'four' },
  ] })

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1024, height: 600 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/client')
    await expect(page.locator('.client-booking-item')).toHaveCount(3)
    const header = page.locator('.client-cabinet-topbar')
    const initial = await box(header)
    for (const selector of ['.dashboard-heading', '.client-bookings-panel']) {
      const bounds = await box(page.locator(selector))
      expect(Math.abs(bounds.x - initial.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(bounds.width - initial.width)).toBeLessThanOrEqual(1)
    }
    for (const filter of ['Активные', 'Отменены', 'Все']) {
      await page.getByRole('tab', { name: new RegExp(filter) }).click()
      const bounds = await box(header)
      expect(Math.abs(bounds.x - initial.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(bounds.width - initial.width)).toBeLessThanOrEqual(1)
    }
  }
})

test('modal respects reduced motion and retains its blurred backdrop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await installFixtures(page, 'admin')
  await page.goto('/admin/dashboard')
  await page.locator('.terminal-time-trigger').first().click()
  const backdrop = page.locator('.time-picker-backdrop')
  await expect(backdrop).toBeVisible()
  expect(await backdrop.evaluate((element) => getComputedStyle(element).backdropFilter)).toContain('blur')
  expect(await page.locator('.time-picker-dialog').evaluate((element) => getComputedStyle(element).animationName)).toBe('none')
  await page.keyboard.press('Escape')
  await expect(backdrop).toBeHidden()
})

test('past appointments show the year and cannot be cancelled even while the visit is in progress', async ({ page }) => {
  await installFixtures(page, 'client', { clientBookings: [
    bookings[0],
    { ...bookings[0], id: 'ongoing', status: 'InProgress' },
    { ...bookings[0], id: 'past', date: '2025-01-04', status: 'Past' },
  ] })
  await page.goto('/client')
  await expect(page.getByText('Идёт сейчас')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Отменить запись' })).toHaveCount(1)
  await page.getByRole('tab', { name: /Прошедшие/ }).click()
  await expect(page.locator('.client-booking-item')).toHaveCount(1)
  await expect(page.locator('.booking-date-tile')).toContainText('2025')
  await expect(page.locator('.booking-status')).toHaveText('Прошла')
  await expect(page.getByRole('button', { name: 'Отменить запись' })).toHaveCount(0)
  await page.getByRole('tab', { name: /Активные/ }).click()
  await expect(page.locator('.client-booking-item')).toHaveCount(2)
  await expect(page.getByText('Прошла', { exact: true })).toHaveCount(0)
})

test('client filters remain aligned on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await installFixtures(page, 'client')
  await page.goto('/client')
  await expect(page.locator('.client-booking-item')).toHaveCount(2)
  const filters = await expectNoOverlaps(page.locator('.filter-tabs button'))
  for (const filter of filters) {
    expect(filter.x).toBeGreaterThanOrEqual(0)
    expect(filter.x + filter.width).toBeLessThanOrEqual(390)
  }
})

test('authentication routes fit the viewport without vertical scrolling', async ({ page }) => {
  const viewports = [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 },
    { width: 1280, height: 600 },
    { width: 1024, height: 600 },
    { width: 390, height: 844 },
    { width: 390, height: 568 },
    { width: 320, height: 568 },
  ]

  await installFixtures(page)
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    for (const route of ['/admin', '/admin?mode=login', '/client']) {
      await page.goto(route)
      const measurements = await page.evaluate(() => ({
        viewportHeight: window.innerHeight,
        documentHeight: document.documentElement.scrollHeight,
        bodyHeight: document.body.scrollHeight,
        frameHeight: document.querySelector<HTMLElement>('.auth-route-frame')?.scrollHeight ?? 0,
      }))
      expect(measurements.documentHeight, `${route} document overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(measurements.viewportHeight + 1)
      expect(measurements.bodyHeight, `${route} body overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(measurements.viewportHeight + 1)
      expect(measurements.frameHeight, `${route} auth frame overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(measurements.viewportHeight + 1)

      const panel = await box(page.locator('.auth-panel'))
      const card = await box(page.locator('.auth-card'))
      expect(card.y).toBeGreaterThanOrEqual(panel.y - 1)
      expect(card.y + card.height).toBeLessThanOrEqual(panel.y + panel.height + 1)
      const cardContent = await page.locator('.auth-card').evaluate((element) => ({
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      }))
      expect(cardContent.scrollHeight, `${route} card content clipping at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(cardContent.clientHeight + 1)
      const aside = page.locator('.auth-aside')
      if (await aside.isVisible()) {
        const asideContent = await aside.evaluate((element) => ({
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
        }))
        expect(asideContent.scrollHeight, `${route} aside content clipping at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(asideContent.clientHeight + 1)
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/admin')
  const features = page.locator('.auth-aside-feature')
  await expect(features).toHaveCount(3)
  for (const feature of await features.all()) {
    const appearance = await feature.evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        background: style.backgroundColor,
        borderRadius: style.borderRadius,
        borderLeft: style.borderLeftWidth,
        borderRight: style.borderRightWidth,
        cursor: style.cursor,
      }
    })
    expect(appearance.background).toBe('rgba(0, 0, 0, 0)')
    expect(appearance.borderRadius).toBe('0px')
    expect(appearance.borderLeft).toBe('0px')
    expect(appearance.borderRight).toBe('0px')
    expect(appearance.cursor).toBe('auto')
  }
})

test('public calendar skeleton matches the live calendar geometry at desktop, tablet and mobile sizes', async ({ page }) => {
  const viewports = [
    { width: 1440, height: 900 },
    { width: 1024, height: 600 },
    { width: 900, height: 800 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 390, height: 568 },
    { width: 320, height: 568 },
  ]
  const selectors = [
    '.calendar-topbar',
    '.calendar-hero',
    '.calendar-provider-block',
    '.calendar-provider-card',
    '.calendar-provider-meta',
    '.calendar-booking-layout',
    '.calendar-board',
    '.calendar-board-heading',
    '.calendar-date-heading',
    '.calendar-date-viewport',
    '.calendar-date-grid',
    '.calendar-date-option',
    '.calendar-time-heading',
    '.calendar-slot-grid',
    '.calendar-slot',
    '.calendar-legend',
    '.booking-aside',
    '.booking-placeholder',
  ]

  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await installFixtures(page, undefined, { calendarDelayMs: 25, holdFontReadiness: true })
    await page.goto('/c/demo')
    await expect(page.locator('.calendar-page-skeleton')).toBeVisible()
    await expect(page.locator('.calendar-page-skeleton .calendar-provider-card strong')).toHaveText('Студия красоты')
    await expect(page.locator('.calendar-page-skeleton .calendar-board')).toBeVisible()
    await expect(page.locator('.calendar-page')).toHaveCount(1)
    await expect(page.locator('.calendar-page.is-loading')).toHaveCount(0)
    await expect(page.locator('.calendar-page-skeleton .calendar-date-option.active')).toHaveCount(1)

    const skeletonGeometry = await page.evaluate((targets) => {
      const root = document.querySelector('.calendar-page-skeleton')
      if (!root) throw new Error('Calendar skeleton is missing')
      return Object.fromEntries(targets.map((selector) => {
        const elements = [...root.querySelectorAll<HTMLElement>(selector)]
        return [selector, elements.map((element) => {
          const rect = element.getBoundingClientRect()
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        })]
      }))
    }, selectors)

    await page.evaluate(() => (window as unknown as { releaseCalendarFonts?: () => void }).releaseCalendarFonts?.())
    await expect(page.locator('.calendar-page-skeleton')).toHaveCount(0)
    await expect(page.locator('.calendar-page:not(.calendar-page-skeleton) .calendar-board')).toBeVisible()

    const liveGeometry = await page.evaluate((targets) => {
      const root = document.querySelector('.calendar-page:not(.calendar-page-skeleton)')
      if (!root) throw new Error('Live calendar is missing')
      return Object.fromEntries(targets.map((selector) => {
        const elements = [...root.querySelectorAll<HTMLElement>(selector)]
        return [selector, elements.map((element) => {
          const rect = element.getBoundingClientRect()
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        })]
      }))
    }, selectors)

    for (const selector of selectors) {
      const before = skeletonGeometry[selector as keyof typeof skeletonGeometry]
      const after = liveGeometry[selector as keyof typeof liveGeometry]
      expect(after.length, `${selector} element count at ${viewport.width}x${viewport.height}`).toBe(before.length)
      for (let index = 0; index < before.length; index++) {
        for (const dimension of ['x', 'y', 'width', 'height'] as const) {
          expect(
            Math.abs(after[index][dimension] - before[index][dimension]),
            `${selector}[${index}] ${dimension} differs at ${viewport.width}x${viewport.height}`,
          ).toBeLessThanOrEqual(1)
        }
      }
    }
  }
})
