import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

const roman = (text) => ({ text, italic: false })
const italic = (text) => ({ text, italic: true })
const blank = {
  signalled_by: 'italics',
  page: null,
  from: null,
  to: null,
  memory: null,
  trigger: null,
  answer: null,
  trigger_type: null,
  confidence: null,
  last_heard: null,
  heard_again: null,
  note: null,
  trigger_at: null,
  answer_at: null,
  last_heard_at: null,
  heard_again_at: null,
}

// Invented prose.
const data = {
  paragraphs: [
    { number: 1, runs: [roman('Ada hung the blue cup. The kettle hissed.')] },
    { number: 2, runs: [italic('Ring the bell'), roman(' she said. '), italic('Now sweep.')] },
    { number: 3, runs: [roman('“Nobody answered.”')] },
  ],
  shifts: [
    {
      ...blank,
      id: 'p2',
      from: 'Harvest morning',
      to: 'The winter wedding',
      trigger: 'the kettle hissed',
      answer: 'ring the bell',
      trigger_type: 'sound',
      confidence: 'medium',
      note: 'Draft, unchecked. The hiss joins both kitchens.',
      at: { paragraph: 2, start: 0 },
      trigger_at: { paragraph: 1, start: 23, end: 40 },
      answer_at: { paragraph: 2, start: 0, end: 13 },
    },
    {
      ...blank,
      id: 'p2b',
      to: 'Harvest morning',
      trigger_type: 'unclear',
      at: { paragraph: 2, start: 24 },
    },
    {
      ...blank,
      id: 'p3',
      signalled_by: 'none',
      trigger: 'bell she said',
      answer: 'nobody answered',
      last_heard: 'kettle hissed',
      heard_again: 'nobody',
      note: 'Read by hand.',
      at: { paragraph: 3, start: 0 },
      trigger_at: { paragraph: 2, start: 9, end: 22 },
      answer_at: { paragraph: 3, start: 1, end: 16 },
      last_heard_at: { paragraph: 1, start: 27, end: 40 },
      heard_again_at: { paragraph: 3, start: 1, end: 7 },
    },
  ],
}

const texts = data.paragraphs.map(({ runs }) => runs.map((run) => run.text).join(''))
const marker = (number) =>
  screen.getByRole('button', { name: new RegExp(`^Shift ${number} of 3, `) })
const panel = () => screen.queryByRole('complementary')
/** The marked words, with a bar between those of separate paragraphs. */
const highlighted = (kind) =>
  [...document.querySelectorAll('main > p')]
    .map((p) => [...p.querySelectorAll(`mark${kind}`)].map((mark) => mark.textContent).join(''))
    .filter(Boolean)
    .join(' | ')

function expectWholeText() {
  const paragraphs = [...document.querySelectorAll('main > p')]
  expect(paragraphs.map((paragraph) => paragraph.textContent)).toEqual(texts)
}

let user
let textResized
beforeEach(() => {
  // jsdom has no ResizeObserver.
  globalThis.ResizeObserver = class {
    constructor(callback) {
      textResized = callback
    }
    observe() {}
    disconnect() {}
  }
  // jsdom has no layout, so it does not scroll.
  Element.prototype.scrollIntoView = vi.fn()
  user = userEvent.setup()
  render(<App data={data} />)
})

test('REQ-07: the page opens as the plain passage', () => {
  expectWholeText()
  const italics = [...document.querySelectorAll('main i')].map((element) => element.textContent)
  expect(italics).toEqual(['Ring the bell', 'Now sweep.'])
  expect(screen.getAllByRole('button')).toHaveLength(3)
  expect(panel()).toBeNull()
  expect(highlighted('')).toBe('')
  for (const words of [/Harvest/, /wedding/, /sound/i, /confidence/i]) {
    expect(within(screen.getByRole('main')).queryByText(words)).toBeNull()
  }
})

test('REQ-11: each mark shows whether italics signal the leap, and a key explains both', () => {
  const kinds = [1, 2, 3].map((number) => ({
    label: marker(number).getAttribute('aria-label'),
    drawing: marker(number).innerHTML,
  }))
  expect(kinds.map(({ label }) => label)).toEqual([
    'Shift 1 of 3, in italics',
    'Shift 2 of 3, in italics',
    'Shift 3 of 3, without italics',
  ])
  expect(kinds[1].drawing).toBe(kinds[0].drawing)
  expect(kinds[2].drawing).not.toBe(kinds[0].drawing)

  const [sound, broken] = within(screen.getByRole('list')).getAllByRole('listitem')
  expect(sound.textContent).toContain('in italics')
  expect(sound.innerHTML).toContain(kinds[0].drawing)
  expect(broken.textContent).toContain('no italics')
  expect(broken.innerHTML).toContain(kinds[2].drawing)
})

test('REQ-14: the title page shows the woodcut', () => {
  expect(screen.getByRole('img', { name: /^Woodcut/ })).toBeTruthy()
})

test('the header says how many readings are unchecked drafts', () => {
  expect(screen.getByText('1 of 3 readings is an unchecked draft.')).toBeTruthy()
})

test('INV-1: no selection changes the text', async () => {
  for (const number of [1, 2, 3]) {
    await user.click(marker(number))
    expectWholeText()
  }
  await user.keyboard('{Escape}')
  expectWholeText()
})

test.each(['click', '{Enter}', ' '])('REQ-08: %j on a marker shows its reading', async (key) => {
  if (key === 'click') {
    await user.click(marker(1))
  } else {
    marker(1).focus()
    await user.keyboard(key)
  }
  const reading = within(panel())
  const [before, after, ...others] = reading.getAllByRole('figure')
  expect(before.textContent).toBe('Beforethe kettle hissed')
  expect(after.textContent).toBe('Afterring the bell')
  expect(others).toEqual([])
  expect(reading.getByText('from').nextElementSibling.textContent).toBe('Harvest morning')
  expect(reading.getByText('to').nextElementSibling.textContent).toBe('The winter wedding')
  expect(reading.getByText('Sound · Medium confidence')).toBeTruthy()
  expect(highlighted('.link')).toBe('The kettle hissed | Ring the bell')
  expect(highlighted('.echo')).toBe('')
  expect(document.activeElement).toBe(marker(1))
})

test('REQ-08: a trigger is highlighted across a change of italics', async () => {
  await user.click(marker(3))
  expect(highlighted('.link')).toBe('bell she said | Nobody\u2002answered')
})

test('REQ-12: returning words are shown with their distance and marked apart', async () => {
  await user.click(marker(3))
  const [, , last, again] = within(panel()).getAllByRole('figure')
  expect(last.textContent).toBe('Last heardkettle hissed')
  expect(again.textContent).toBe('Heard again, 2 paragraphs laternobody')
  expect(highlighted('.echo')).toBe('kettle hissed | Nobody')
  // These words are also part of the answer.
  expect(highlighted('.link.echo')).toBe('Nobody')
  expectWholeText()
})

test('REQ-12: a leap without a link says so and leaves out blank fields', async () => {
  await user.click(marker(2))
  const reading = within(panel())
  expect(reading.getByText('No link found in the words')).toBeTruthy()
  expect(reading.queryAllByRole('figure')).toEqual([])
  expect(reading.getByText('to').nextElementSibling.textContent).toBe('Harvest morning')
  expect(reading.queryByText('from')).toBeNull()
  expect(reading.queryByText(/confidence|null/i)).toBeNull()
  expect(highlighted('')).toBe('')
})

test.each(['Escape', 'the close button', 'the same marker'])('REQ-08: %s closes', async (way) => {
  await user.click(marker(1))
  if (way === 'Escape') await user.keyboard('{Escape}')
  if (way === 'the close button') await user.click(screen.getByRole('button', { name: 'Close' }))
  if (way === 'the same marker') await user.click(marker(1))
  expect(panel()).toBeNull()
  expect(highlighted('')).toBe('')
  expect(document.activeElement).toBe(marker(1))
})

test('REQ-08: an unchecked draft is labelled once', async () => {
  await user.click(marker(1))
  expect(within(panel()).getByText('Unchecked draft')).toBeTruthy()
  expect(within(panel()).getByText('The hiss joins both kitchens.')).toBeTruthy()
  expect(panel().textContent).not.toContain('Draft, unchecked')
})

test('REQ-08: a checked reading is not labelled as a draft', async () => {
  await user.click(marker(3))
  expect(within(panel()).getByText('Read by hand.')).toBeTruthy()
  expect(within(panel()).queryByText(/draft/)).toBeNull()
})

test('selecting another shift changes the panel directly', async () => {
  await user.click(marker(1))
  await user.click(marker(2))
  expect(panel().getAttribute('aria-label')).toBe('Shift 2 of 3')
  expect(marker(1).getAttribute('aria-expanded')).toBe('false')
  expect(marker(2).getAttribute('aria-expanded')).toBe('true')
})

test('next and previous move between shifts by keyboard and stop at the ends', async () => {
  await user.click(marker(1))
  screen.getByRole('button', { name: 'Next shift' }).focus()
  await user.keyboard('{Enter}{Enter}{Enter}')
  expect(panel().getAttribute('aria-label')).toBe('Shift 3 of 3')
  expect(Element.prototype.scrollIntoView.mock.instances).toEqual([marker(2), marker(3)])
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next shift' }))
  await user.click(screen.getByRole('button', { name: 'Previous shift' }))
  expect(panel().getAttribute('aria-label')).toBe('Shift 2 of 3')
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(marker(2))
})

test('REQ-11: marks move with their lines when the fonts change the layout', () => {
  Object.defineProperty(marker(1), 'offsetParent', { value: document.body })
  marker(1).nextElementSibling.getClientRects = () => [{ top: 300, height: 20, width: 50 }]
  textResized()
  expect(marker(1).style.top).toBe('310px')
})
