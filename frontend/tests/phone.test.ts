import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatPhoneInput, formatPhoneWhileTyping, isValidPhoneInput } from '../src/utils/phone.ts'

test('formats local, trunk and international forms without dropping digits', () => {
  assert.equal(formatPhoneInput('8123456789'), '+7 (812) 345-67-89')
  assert.equal(formatPhoneInput('88123456789'), '+7 (812) 345-67-89')
  assert.equal(formatPhoneInput('+78123456789'), '+7 (812) 345-67-89')
  assert.equal(formatPhoneInput('89991234567'), '+7 (999) 123-45-67')
  assert.equal(formatPhoneInput('+7 812 345 67 890'), '+7 812 345 67 890')
  assert.equal(formatPhoneInput('00442079460958'), '00442079460958')
})

test('accepts complete phone numbers and rejects incomplete or malformed values', () => {
  for (const phone of ['9001234567', '89991234567', '+7 (999) 123-45-67', '8123456789', '00442079460958', '+1 (415) 555-2671']) {
    assert.equal(isValidPhoneInput(phone), true, phone)
  }
  for (const phone of ['', '+7 (900)', '899912345', '+7123456789', '0044', 'abc', '+0123456789']) {
    assert.equal(isValidPhoneInput(phone), false, phone)
  }
})

test('keeps the input masked while preserving ambiguous first digits', () => {
  assert.equal(formatPhoneWhileTyping('9001234567'), '+7 (900) 123-45-67')
  assert.equal(formatPhoneWhileTyping('89991234567'), '8 (999) 123-45-67')
  assert.equal(formatPhoneWhileTyping('8123456789'), '8 (123) 456-78-9')
  assert.equal(formatPhoneWhileTyping('+'), '+')
  assert.equal(formatPhoneWhileTyping('+78123456789'), '+7 (812) 345-67-89')
  assert.equal(formatPhoneWhileTyping('0'), '0')
  assert.equal(formatPhoneWhileTyping('00442079460958'), '00442079460958')
})
