import { expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { validate } from '../src/schema.ts'

type Json = Record<string, unknown>
const read = (name: string): Json =>
  JSON.parse(fs.readFileSync(path.join(import.meta.dir, '..', 'characters', name + '.json'), 'utf8'))
const person = read('rosa')
const creature = read('moss')

function edit(base: Json, change: (c: Json) => void): Json {
  const c = structuredClone(base)
  change(c)
  return c
}

test('rejects an unknown option', () => {
  expect(validate(edit(person, (c) => (c.shirt = 1)))).toEqual([
    'shirt is not an option. Options here: name, kind, height, proportions, palette, head, hair, hat, top, bottom, shoes, hands, extras',
  ])
})

test('rejects a value outside an enum', () => {
  expect(validate(edit(person, (c) => (c.top = { ...(c.top as Json), type: 'vest' })))).toEqual([
    'top.type: "vest" is not allowed. Use one of: hoodie, tee, jumper, coat',
  ])
})

test('rejects a missing required palette key', () => {
  expect(validate(edit(person, (c) => delete (c.palette as Json).skin)))
    .toEqual(['palette.skin is missing'])
})

test('rejects a hat without a type', () => {
  expect(validate(edit(person, (c) => (c.hat = { color: 'accent' })))).toEqual([
    'hat.type is missing. Use one of: beanie, cap (or leave "hat" out)',
  ])
})

test('rejects a coat over a skirt', () => {
  const cfg = edit(person, (c) => {
    c.top = { type: 'coat' }
    c.bottom = { type: 'skirt' }
  })
  expect(validate(cfg)).toEqual([
    'top.type "coat" with bottom.type "skirt" is not supported: the two tear through each other. Use trousers or shorts under a coat, or a jumper over a skirt',
  ])
})

test('rejects a non-integer number of teeth', () => {
  expect(validate(edit(creature, (c) => (c.face = { ...(c.face as Json), teeth: 2.5 })))).toEqual([
    'face.teeth: 2.5 is not allowed',
  ])
})
