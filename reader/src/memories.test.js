import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  findStretches,
  followMemory,
  listMemories,
  nameInSentence,
  ordinal,
  placeEvents,
} from './memories.js'

// Invented prose.
const paragraphs = [
  'Ada hung the cup.',
  '“Mind the step.” The rain began',
  'and stopped.',
  'The bell rang.',
].map((text, i) => ({ number: i + 1, runs: [{ text, italic: false }] }))
const leap = (id, paragraph, start, from, to, memory = null) => ({
  id,
  from,
  to,
  memory,
  at: { paragraph, start },
})

const wordsOf = (all, stretches) =>
  stretches
    .flatMap(({ parts }) => parts)
    .map(({ number, start, end }) => {
      const { runs } = all.find((paragraph) => paragraph.number === number)
      return runs.map((run) => run.text).join('').slice(start, end)
    })
    .join('')
const wholeOf = (all) => all.flatMap(({ runs }) => runs.map((run) => run.text)).join('')

test('a stretch takes the opening quotation mark, but not words before a leap', () => {
  const stretches = findStretches(paragraphs, [
    leap('a', 2, 1, 'today', 'winter', 'The step'),
    leap('b', 2, 17, 'winter', 'today', 'The present'),
  ])
  expect(stretches.map(({ memory, parts }) => [memory, parts])).toEqual([
    ['The present', [{ number: 1, start: 0, end: 17 }]],
    ['The step', [{ number: 2, start: 0, end: 17 }]],
    [
      'The present',
      [
        { number: 2, start: 17, end: 31 },
        { number: 3, start: 0, end: 12 },
        { number: 4, start: 0, end: 14 },
      ],
    ],
  ])
  expect(wordsOf(paragraphs, stretches)).toBe(wholeOf(paragraphs))
})

test.each([
  [null, 'winter'],
  ['today', 'winter'],
])('an opening in %j that no leap returns to belongs to no memory', (from, to) => {
  const stretches = findStretches(paragraphs, [leap('a', 2, 0, from, to, 'The step')])
  expect(stretches.map(({ memory }) => memory)).toEqual([null, 'The step'])
  expect(listMemories(stretches)).toEqual([{ name: 'The step', total: 1 }])
})

test('a leap with no words of its own makes no stretch', () => {
  const stretches = findStretches(paragraphs, [
    leap('a', 1, 0, 'today', 'winter', 'The step'),
    leap('b', 3, 0, 'winter', 'spring', 'The rain'),
    leap('c', 3, 0, 'spring', 'winter', 'The step'),
  ])
  expect(stretches.map(({ shift }) => shift.id)).toEqual(['a', 'c'])
  expect(wordsOf(paragraphs, stretches)).toBe(wholeOf(paragraphs))
})

test('neighbouring stretches of one memory interrupt as one, counting a shared paragraph once', () => {
  const stretches = findStretches(paragraphs, [
    leap('a', 2, 1, 'today', 'winter', 'The step'),
    leap('b', 2, 17, 'winter', 'spring', 'The step'),
    leap('c', 3, 0, 'spring', 'dusk'),
    leap('d', 4, 0, 'dusk', 'today', 'The present'),
  ])
  const { stretches: present, cutOffBy } = followMemory(stretches, 'The present')
  expect(present.map(({ interruptions }) => interruptions)).toEqual([
    null,
    [
      { memory: 'The step', paragraphs: 1 },
      { memory: null, paragraphs: 1 },
    ],
  ])
  expect(cutOffBy).toBeNull()
  const step = followMemory(stretches, 'The step')
  expect(step.stretches.map(({ interruptions }) => interruptions)).toEqual([null, []])
  expect(step.cutOffBy.shift.id).toBe('c')
})

test('a memory that interrupts more than once is named once, and unnamed times stay apart', () => {
  const stretches = findStretches(paragraphs, [
    leap('a', 1, 4, 'today', 'winter', 'The step'),
    leap('b', 2, 0, 'winter', 'dusk'),
    leap('c', 2, 17, 'dusk', 'winter', 'The step'),
    leap('d', 3, 0, 'winter', 'spring'),
    leap('e', 4, 0, 'spring', 'today', 'The present'),
  ])
  expect(followMemory(stretches, 'The present').stretches[1].interruptions).toEqual([
    { memory: 'The step', paragraphs: 2 },
    { memory: null, paragraphs: 1 },
    { memory: null, paragraphs: 1 },
  ])
})

test('only an article changes case inside a sentence', () => {
  expect(['The letter', "Ada's garden", null].map(nameInSentence)).toEqual([
    'the letter',
    "Ada's garden",
    'another time',
  ])
})

test('events are placed by paragraph, and by the list within one paragraph', () => {
  const places = (...paragraphs) => {
    const { events, inOrder } = placeEvents(paragraphs.map((p) => ({ what: 'Tea', paragraphs: p })))
    return [inOrder, ...events.map(({ tellings }) => tellings.map(({ place }) => place))]
  }
  expect(places([4], [4], [9])).toEqual([true, [1], [2], [3]])
  expect(places([9], [4])).toEqual([false, [2], [1]])
  expect(places([4], [12, 9])).toEqual([false, [1], [2, 3]])
})

test('ordinals have the right endings', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(ordinal).join(' ')).toBe(
    '1st 2nd 3rd 4th 11th 12th 13th 21st 112th',
  )
})

// The novel's text is not in the repository, so this runs only where it has been extracted.
const real = resolve(import.meta.dirname, '../../data/text/reader.json')
describe.runIf(existsSync(real))('with the real data', () => {
  const data = existsSync(real) ? JSON.parse(readFileSync(real, 'utf8')) : {}

  test('INV-1: the stretches joined in order are the whole passage', () => {
    const stretches = findStretches(data.paragraphs, data.shifts)
    // Compared as a boolean, so that a failure does not print the novel.
    expect(wordsOf(data.paragraphs, stretches) === wholeOf(data.paragraphs)).toBe(true)
  })

  test('REQ-13: the letter has four stretches, 0, 1 and 53 paragraphs apart', () => {
    const { stretches } = followMemory(findStretches(data.paragraphs, data.shifts), 'The letter')
    expect(stretches.map(({ shift }) => shift.id)).toEqual(['p10', 'p12', 'p40', 'p122'])
    const between = stretches
      .slice(1)
      .map(({ interruptions }) => interruptions.reduce((sum, { paragraphs }) => sum + paragraphs, 0))
    expect(between).toEqual([0, 1, 53])
  })

  test('REQ-15: the letter opens with its sixth event, and Roskus calls 1st and 6th', () => {
    const placesIn = (name) => {
      const { events } = placeEvents(data.memories.find((memory) => memory.name === name).events)
      return events.map(({ tellings }) => tellings.map(({ place }) => place))
    }
    expect(placesIn('The letter').findIndex(([place]) => place === 1)).toBe(5)
    const roskus = data.memories
      .find(({ name }) => name === "Damuddy's death")
      .events.findIndex(({ what }) => what.startsWith('Roskus calls'))
    expect(placesIn("Damuddy's death")[roskus]).toEqual([1, 6])
  })

  test('REQ-15: every event is in a paragraph that its memory shows', () => {
    const stretches = findStretches(data.paragraphs, data.shifts)
    for (const { name, events } of data.memories) {
      const shown = followMemory(stretches, name).stretches.flatMap(({ parts }) => parts)
      const numbers = shown.map(({ number }) => number)
      expect(numbers).toEqual(expect.arrayContaining(events.flatMap((event) => event.paragraphs)))
    }
  })
})
