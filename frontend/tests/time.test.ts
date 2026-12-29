import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeTimePart, parseTimePart } from '../src/utils/time.ts'

test('parseTimePart accepts valid 24-hour time parts', () => {
  assert.equal(parseTimePart('0', 23), 0)
  assert.equal(parseTimePart('00', 23), 0)
  assert.equal(parseTimePart('1', 23), 1)
  assert.equal(parseTimePart('09', 23), 9)
  assert.equal(parseTimePart('23', 23), 23)
  assert.equal(parseTimePart('59', 59), 59)
})

test('parseTimePart rejects empty, malformed and out-of-range values', () => {
  for (const value of ['', ' ', ' 1', '1 ', '1x', '-1', '+1', '1.0', '123']) {
    assert.equal(parseTimePart(value, 23), null, `hour value ${JSON.stringify(value)}`)
  }

  assert.equal(parseTimePart('24', 23), null)
  assert.equal(parseTimePart('60', 59), null)
  assert.equal(parseTimePart('99', 59), null)
})

test('normalizeTimePart pads valid values without converting invalid input to zero', () => {
  assert.equal(normalizeTimePart('1', 23), '01')
  assert.equal(normalizeTimePart('9', 59), '09')
  assert.equal(normalizeTimePart('00', 23), '00')
  assert.equal(normalizeTimePart('', 23), '')
  assert.equal(normalizeTimePart('24', 23), '24')
  assert.equal(normalizeTimePart('1x', 59), '1x')
})
