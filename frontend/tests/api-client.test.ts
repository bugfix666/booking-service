import assert from 'node:assert/strict'
import test from 'node:test'
import { api, ApiError, ApiNetworkError, ApiResponseError } from '../src/api/client.ts'

const originalFetch = globalThis.fetch

test('API client validates a valid public calendar payload', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    admin: { name: 'Анна Иванова', businessName: null },
    schedule: {
      workingDays: [1, 2],
      startTime: '10:00',
      endTime: '12:00',
      format: 'Individual',
      maxParticipants: 1,
      slotDurationMinutes: 60,
    },
    slots: [{ date: '2026-12-28', startTime: '10:00', available: 1, capacity: 1 }],
    message: null,
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })

  try {
    const calendar = await api.getCalendar('public slug')
    assert.equal(calendar.admin.name, 'Анна Иванова')
    assert.equal(calendar.schedule?.slotDurationMinutes, 60)
    assert.equal(calendar.slots[0]?.available, 1)
    assert.equal(calendar.message, undefined)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('API client rejects malformed successful JSON and invalid response structures', async () => {
  globalThis.fetch = async () => new Response('{invalid', { status: 200 })
  try {
    await assert.rejects(api.getCalendar('slug'), ApiResponseError)
  } finally {
    globalThis.fetch = originalFetch
  }

  globalThis.fetch = async () => new Response(JSON.stringify({ admin: {}, schedule: null, slots: null }), { status: 200 })
  try {
    await assert.rejects(api.getCalendar('slug'), ApiResponseError)
  } finally {
    globalThis.fetch = originalFetch
  }

  const validAdmin = { name: 'Анна Иванова', businessName: null }
  globalThis.fetch = async () => new Response(JSON.stringify({
    admin: validAdmin,
    schedule: null,
    slots: [{ date: '2026-02-31', startTime: '10:00', available: 1, capacity: 1 }],
  }), { status: 200 })
  try {
    await assert.rejects(api.getCalendar('slug'), ApiResponseError)
  } finally {
    globalThis.fetch = originalFetch
  }

  globalThis.fetch = async () => new Response(JSON.stringify({
    admin: validAdmin,
    schedule: {
      workingDays: [1], startTime: '10:00', endTime: '12:00',
      format: 'Individual', maxParticipants: 3, slotDurationMinutes: 60,
    },
    slots: [],
  }), { status: 200 })
  try {
    await assert.rejects(api.getCalendar('slug'), ApiResponseError)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('API client preserves structured HTTP errors separately from network errors', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { code: 'SLOT_FULL', message: 'На это время больше нет свободных мест.' },
  }), { status: 409, headers: { 'Content-Type': 'application/json' } })
  try {
    await assert.rejects(api.getCalendar('slug'), (error: unknown) => {
      assert.ok(error instanceof ApiError)
      assert.equal(error.status, 409)
      assert.equal(error.code, 'SLOT_FULL')
      return true
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  globalThis.fetch = async () => { throw new TypeError('network unavailable') }
  try {
    await assert.rejects(api.getCalendar('slug'), ApiNetworkError)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('API client treats a successful empty body as an invalid response', async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 })
  try {
    await assert.rejects(api.getCalendar('slug'), ApiResponseError)
  } finally {
    globalThis.fetch = originalFetch
  }
})
