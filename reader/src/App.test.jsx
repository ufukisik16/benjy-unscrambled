import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

const roman = (text) => ({ text, italic: false })
const italic = (text) => ({ text, italic: true })
const blank = {
  page: null,
  from: null,
  to: null,
  trigger: null,
  trigger_type: null,
  confidence: null,
  note: null,
  trigger_at: null,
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
      trigger_type: 'sound',
      confidence: 'medium',
      note: 'Draft, unchecked. The hiss joins both kitchens.',
      at: { paragraph: 2, start: 0 },
      trigger_at: { paragraph: 1, start: 23, end: 40 },
    },
    { ...blank, id: 'p2b', to: 'Harvest morning', at: { paragraph: 2, start: 24 } },
    {
      ...blank,
      id: 'p3',
      trigger: 'bell she said',
      note: 'Read by hand.',
      at: { paragraph: 3, start: 0 },
      trigger_at: { paragraph: 2, start: 9, end: 22 },
    },
  ],
}

const texts = data.paragraphs.map(({ runs }) => runs.map((run) => run.text).join(''))
const marker = (number) => screen.getByRole('button', { name: `Shift ${number} of 3` })
const panel = () => screen.queryByRole('complementary')
const highlighted = () =>
  [...document.querySelectorAll('mark')].map((mark) => mark.textContent).join('')

function expectWholeText() {
  const paragraphs = [...document.querySelectorAll('main > p')]
  expect(paragraphs.map((paragraph) => paragraph.textContent)).toEqual(texts)
}

let user
beforeEach(() => {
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
  expect(highlighted()).toBe('')
  for (const words of [/Harvest/, /wedding/, /sound/i, /confidence/i]) {
    expect(screen.queryByText(words)).toBeNull()
  }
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
  expect(reading.getByText('the kettle hissed')).toBeTruthy()
  expect(reading.getByText('from').nextElementSibling.textContent).toBe('Harvest morning')
  expect(reading.getByText('to').nextElementSibling.textContent).toBe('The winter wedding')
  expect(reading.getByText('Sound · Medium confidence')).toBeTruthy()
  expect(highlighted()).toBe('The kettle hissed')
  expect(document.activeElement).toBe(marker(1))
})

test('REQ-08: a trigger is highlighted across a change of italics', async () => {
  await user.click(marker(3))
  expect(highlighted()).toBe('bell she said')
})

test('REQ-08: blank fields are left out', async () => {
  await user.click(marker(2))
  const reading = within(panel())
  expect(reading.getByText('No trigger named')).toBeTruthy()
  expect(reading.getByText('to').nextElementSibling.textContent).toBe('Harvest morning')
  expect(reading.queryByText('from')).toBeNull()
  expect(reading.queryByText(/confidence|null/i)).toBeNull()
  expect(highlighted()).toBe('')
})

test.each(['Escape', 'the close button', 'the same marker'])('REQ-08: %s closes', async (way) => {
  await user.click(marker(1))
  if (way === 'Escape') await user.keyboard('{Escape}')
  if (way === 'the close button') await user.click(screen.getByRole('button', { name: 'Close' }))
  if (way === 'the same marker') await user.click(marker(1))
  expect(panel()).toBeNull()
  expect(highlighted()).toBe('')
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
