import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

// Invented prose.
const texts = [
  'Ada hung the blue cup.',
  '“Shut the gate,” he said. The wind took it.',
  'He ran back for his hat.',
  'The kettle hissed and then the gate swung.',
  'It was dark in the lane.',
  '“Shut the gate,” he said again.',
  'Ada swept the floor.',
]
const leap = (id, paragraph, start, from, to, memory, more) => ({
  id,
  signalled_by: 'none',
  from,
  to,
  memory,
  at: { paragraph, start },
  ...more,
})
const data = {
  paragraphs: texts.map((text, i) => ({ number: i + 1, runs: [{ text, italic: false }] })),
  shifts: [
    leap('a', 2, 1, 'Today', 'The storm', 'The gate'),
    leap('b', 3, 0, 'The storm', 'Before the storm', 'The gate'),
    leap('c', 4, 0, 'Before the storm', 'Today', 'The present'),
    leap('d', 4, 22, 'Today', 'A night walk', null),
    leap('e', 6, 1, 'A night walk', 'The storm', 'The gate', {
      last_heard: 'Shut the gate',
      heard_again: 'shut the gate',
      last_heard_at: { paragraph: 2, start: 1, end: 14 },
      heard_again_at: { paragraph: 6, start: 1, end: 14 },
    }),
    leap('f', 7, 0, 'The storm', 'Today', 'The present'),
  ],
}

const button = (name) => screen.getByRole('button', { name })
const marker = (number) => button(new RegExp(`^Shift ${number} of 6, `))
const panel = () => screen.queryByRole('complementary')
const shownText = () => [...document.querySelectorAll('main > p')].map((p) => p.textContent)
const seams = () => screen.getAllByRole('note').map((seam) => seam.textContent)
const follow = (name) => user.click(button(new RegExp(`^${name}, `)))

let user
beforeEach(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  }
  // jsdom has no layout, so it does not scroll.
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollBy = vi.fn()
  user = userEvent.setup()
  render(<App data={data} />)
})
afterEach(() => vi.restoreAllMocks())

test('REQ-13: the title page lists the named memories in order of first appearance', async () => {
  const contents = screen.getByRole('navigation', { name: 'Follow one memory, or the present' })
  const rows = within(contents).getAllByRole('button')
  expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
    'The present, 3 stretches',
    'The gate, 3 stretches',
  ])
  rows[1].focus()
  await user.keyboard('{Enter}')
  expect(shownText()).toEqual([texts[1], texts[2], texts[5]])
  expect(Element.prototype.scrollIntoView.mock.instances).toEqual([screen.getByRole('main')])
  const head = screen.getByRole('region', { name: 'Following The gate' })
  expect(document.activeElement).toBe(within(head).getByText('The gate'))
  await user.tab()
  expect(document.activeElement).toBe(button('Return to the whole passage'))
})

test('REQ-13: a leap offers its memory, and stays open and in place', async () => {
  await user.click(marker(5))
  button('Follow The gate').focus()
  // The page is shorter once the other memories are gone.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
    const top = screen.queryByRole('region') ? 200 : 700
    return { top, bottom: top }
  })
  await user.keyboard('{Enter}')
  expect(window.scrollBy.mock.calls).toEqual([[0, -500]])
  expect(panel().getAttribute('aria-label')).toBe('Shift 5 of 6')
  expect(document.activeElement).toBe(marker(5))
  expect(screen.queryByRole('button', { name: 'Follow The gate' })).toBeNull()
})

test('REQ-13: seams say what cut in, or that nothing did, and give the words that return', async () => {
  await follow('The gate')
  expect(seams()).toEqual([
    'Nothing cuts in, but the time movestoBefore the storm',
    'Cut off by the present, 1 paragraph; another time, 2 paragraphs.' +
      'Last heardShut the gateHeard again, 4 paragraphs latershut the gate',
    'Cut off by the present, for the last time in this passage.',
  ])
  const echoes = () => [...document.querySelectorAll('mark.echo')].map((mark) => mark.textContent)
  expect(echoes()).toEqual(['Shut the gate', 'Shut the gate'])
  await user.click(marker(2))
  expect(echoes()).toEqual(['Shut the gate', 'Shut the gate'])
})

test('REQ-13: only the part of a paragraph that is in the memory shows', async () => {
  await follow('The present')
  expect(shownText()).toEqual([texts[0], 'The kettle hissed and ', texts[6]])
  expect(seams()).toEqual([
    'Cut off by the gate, 2 paragraphs.',
    'Cut off by another time, 2 paragraphs; the gate, 1 paragraph.',
    'The passage ends here.',
  ])
})

test('REQ-13: a leap into an unnamed memory offers nothing to follow', async () => {
  await user.click(marker(4))
  expect(screen.queryByRole('button', { name: /^Follow/ })).toBeNull()
})

test('REQ-13: next and previous stay in the followed memory', async () => {
  await follow('The gate')
  await user.click(marker(2))
  await user.click(button('Next shift'))
  expect(panel().getAttribute('aria-label')).toBe('Shift 5 of 6')
  expect(button('Next shift').getAttribute('aria-disabled')).toBe('true')
  await user.keyboard('{Enter}')
  expect(panel().getAttribute('aria-label')).toBe('Shift 5 of 6')
  await user.click(button('Previous shift'))
  await user.click(button('Previous shift'))
  expect(panel().getAttribute('aria-label')).toBe('Shift 1 of 6')
  expect(button('Previous shift').getAttribute('aria-disabled')).toBe('true')
})

test('INV-1: Escape closes the panel, then restores the whole text and keeps the focus', async () => {
  await follow('The gate')
  await user.click(marker(5))
  await user.keyboard('{Escape}')
  expect(panel()).toBeNull()
  expect(shownText()).toHaveLength(3)
  await user.keyboard('{Escape}')
  expect(shownText()).toEqual(texts)
  expect(screen.queryAllByRole('note')).toEqual([])
  expect(document.querySelectorAll('mark')).toHaveLength(0)
  expect(document.activeElement).toBe(marker(5))
})

test('INV-1: the running head restores the whole text and leaves the focus where one reads', async () => {
  await follow('The present')
  await user.click(button('Return to the whole passage'))
  expect(shownText()).toEqual(texts)
  expect(screen.getByRole('main').contains(document.activeElement)).toBe(true)
})

test('INV-1: leaving keeps the focused mark in place, though text returns just above it', async () => {
  await follow('The gate')
  await user.click(marker(5))
  await user.keyboard('{Escape}')
  // The stretch before it is higher on the screen and does not move.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const top = this !== marker(5) ? 300 : screen.queryByRole('region') ? 500 : 4000
    return { top, bottom: top }
  })
  window.scrollBy.mockClear()
  await user.keyboard('{Escape}')
  expect(window.scrollBy.mock.calls).toEqual([[0, 3500]])
})

test('INV-1: leaving after reading on past an open leap closes it and keeps the place', async () => {
  await follow('The gate')
  await user.click(marker(2))
  // The open leap is far above the screen, and the last stretch is on it.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const reading = this === marker(5) || this.contains(marker(5))
    const top = !reading ? -2000 : screen.queryByRole('region') ? 400 : 4000
    return { top, bottom: top }
  })
  window.scrollBy.mockClear()
  await user.click(button('Return to the whole passage'))
  expect(panel()).toBeNull()
  expect(shownText()).toEqual(texts)
  expect(window.scrollBy.mock.calls).toEqual([[0, 3600]])
  expect(document.activeElement).toBe(marker(5))
})

test('REQ-13: the panel is placed after the page scrolls its mark clear of the running head', async () => {
  await follow('The gate')
  const order = []
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: -10, bottom: 10 })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40)
  window.scrollBy.mockImplementation(() => order.push('scroll'))
  vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty').mockImplementation(() => order.push('place'))
  await user.click(marker(2))
  expect(order).toContain('scroll')
  expect(order.at(-1)).toBe('place')
})
