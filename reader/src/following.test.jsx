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
const helped = {
  ...data,
  memories: [
    {
      name: 'The gate',
      summary: 'A gate bangs in a storm.',
      events: [
        { what: 'He goes back for a hat.', paragraphs: [3] },
        { what: 'He shouts about the gate.', paragraphs: [2, 6] },
      ],
    },
  ],
}
const inOrder = {
  ...data,
  memories: [
    {
      name: 'The gate',
      summary: 'A gate bangs in a storm.',
      events: [
        { what: 'He shouts.', paragraphs: [2] },
        { what: 'He goes back.', paragraphs: [3] },
      ],
    },
  ],
}

const button = (name) => screen.getByRole('button', { name })
const marker = (number) => button(new RegExp(`^Shift ${number} of 6, `))
const panel = () => screen.queryByRole('complementary')
const shownText = () => [...document.querySelectorAll('main > p')].map((p) => p.textContent)
const seams = () => screen.getAllByRole('note').map((seam) => seam.textContent)
const follow = (name) => user.click(button(new RegExp(`^${name}, `)))

const control = () => screen.queryByRole('button', { name: 'What happens' })
const askForHelp = async (withHelp = helped) => {
  rerender(<App data={withHelp} />)
  await follow('The gate')
  await user.click(control())
}

let user
let rerender
beforeEach(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  }
  // jsdom has no layout, so it does not scroll.
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollBy = vi.fn()
  user = userEvent.setup()
  ;({ rerender } = render(<App data={data} />))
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

test('REQ-15: closed, following a memory with help adds only its control', async () => {
  await follow('The gate')
  const closed = screen.getByRole('main').innerHTML
  expect(control()).toBeNull()
  rerender(<App data={helped} />)
  expect(control().getAttribute('aria-expanded')).toBe('false')
  expect(panel()).toBeNull()
  expect(screen.getByRole('main').innerHTML).toBe(closed)
  expect(screen.getByRole('region').textContent).toBe(
    'The gateWhat happensReturn to the whole passage',
  )
  // This memory has no help.
  await follow('The present')
  expect(control()).toBeNull()
})

test('REQ-15: open, it gives the summary and each event with its places in the telling', async () => {
  await askForHelp()
  expect(control().getAttribute('aria-expanded')).toBe('true')
  const help = screen.getByRole('complementary', { name: 'What happens in the gate' })
  expect(help.querySelector('.reading > p').textContent).toBe('A gate bangs in a storm.')
  expect(help.querySelector('.column').textContent).toBe('told')
  expect(within(help).getAllByRole('button').map((element) => element.textContent)).toEqual([
    '1 He goes back for a hat. Told 2nd.2',
    'first, ',
    '3',
    'Close',
  ])
  expect(within(help).getAllByRole('listitem')[1].textContent).toBe(
    '2 He shouts about the gate.first, 3',
  )
  expect(shownText()).toEqual([texts[1], texts[2], texts[5]])
})

test('REQ-15: a memory told in order says so and has no column', async () => {
  await askForHelp(inOrder)
  expect(panel().textContent).toContain('Told in the order it happened.')
  expect(panel().querySelector('.column, .place')).toBeNull()
  expect(button('1 He shouts.')).toBeTruthy()
})

test.each([
  [/^1 He goes back for a hat\. ?Told 2nd\.$/, 3],
  ['Go to where it is told, 1st', 2],
  ['Go to where it is told, 3rd', 6],
])('REQ-15: %s goes to paragraph %i and leaves the help open', async (name, paragraph) => {
  await askForHelp()
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const top = this.dataset?.paragraph === String(paragraph) ? 900 : 0
    return { top, bottom: top }
  })
  window.scrollBy.mockClear()
  await user.click(button(name))
  // Below the running head, with a gap.
  expect(window.scrollBy.mock.calls).toEqual([[0, 844]])
  expect(document.activeElement.dataset.paragraph).toBe(String(paragraph))
  expect(panel().id).toBe('help')
})

test('REQ-15: the help and a reading replace each other', async () => {
  await askForHelp()
  await user.click(marker(2))
  expect(panel().getAttribute('aria-label')).toBe('Shift 2 of 6')
  expect(control().getAttribute('aria-expanded')).toBe('false')
  await user.click(control())
  expect(panel().id).toBe('help')
  expect(marker(2).getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(control())
})

test.each([
  ['its Close button', () => user.click(button('Close'))],
  ['the control', () => user.click(control())],
  ['Escape', () => user.keyboard('{Escape}')],
])('REQ-15: %s closes the help, and Escape then leaves the memory', async (_, close) => {
  await askForHelp()
  await user.click(button('Go to where it is told, 3rd'))
  await close()
  expect(panel()).toBeNull()
  expect(document.activeElement).toBe(control())
  expect(shownText()).toHaveLength(3)
  await user.keyboard('{Escape}')
  expect(shownText()).toEqual(texts)
})

test('REQ-15: the help is closed each time a memory is entered', async () => {
  await askForHelp()
  await follow('The gate')
  expect(panel()).toBeNull()
  await user.click(control())
  await user.click(button('Return to the whole passage'))
  expect(panel()).toBeNull()
  await follow('The gate')
  expect(panel()).toBeNull()
})
