import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Paling, { isBroken } from './Paling.jsx'
import Panel, { isDraft } from './Panel.jsx'
import Woodcut from './Woodcut.jsx'
import { alignMarkers, bringIntoView, placePanel } from './layout.js'

/** The quotations of a shift that can be marked in the text, and what each is marked as. */
function findHighlights(shift) {
  if (!shift) return []
  return [
    { ...shift.trigger_at, kind: 'link' },
    { ...shift.answer_at, kind: 'link' },
    { ...shift.last_heard_at, kind: 'echo' },
    { ...shift.heard_again_at, kind: 'echo' },
  ].filter((highlight) => highlight.paragraph)
}

/** Cut a paragraph where its style changes, a shift begins, or a highlight starts or ends. */
function splitParagraph({ number, runs }, shifts, highlights) {
  const here = highlights.filter((highlight) => highlight.paragraph === number)
  const cuts = [
    ...shifts.map((shift) => shift.at.start),
    ...here.flatMap(({ start, end }) => [start, end]),
  ]

  const pieces = []
  let runStart = 0
  for (const { text, italic } of runs) {
    const runEnd = runStart + text.length
    const inside = cuts.filter((cut) => cut > runStart && cut < runEnd)
    const edges = [...new Set([runStart, ...inside, runEnd])].sort((a, b) => a - b)
    for (let i = 0; i < edges.length - 1; i++) {
      const start = edges[i]
      const covering = here.filter((highlight) => start >= highlight.start && start < highlight.end)
      pieces.push({
        start,
        text: text.slice(start - runStart, edges[i + 1] - runStart),
        italic,
        // The same words can be both the link and the words that return.
        kinds: [...new Set(covering.map((highlight) => highlight.kind))].join(' '),
      })
    }
    runStart = runEnd
  }
  return pieces
}

function Piece({ text, italic, kinds }) {
  const words = italic ? <i>{text}</i> : <span>{text}</span>
  return kinds ? <mark className={kinds}>{words}</mark> : words
}

function Paragraph({ paragraph, shifts, highlights, renderMarker }) {
  return (
    <p>
      {splitParagraph(paragraph, shifts, highlights).map((piece) => (
        <Fragment key={piece.start}>
          {shifts.filter((shift) => shift.at.start === piece.start).map(renderMarker)}
          <Piece {...piece} />
        </Fragment>
      ))}
    </p>
  )
}

export default function App({ data }) {
  const { paragraphs, shifts } = data
  const [selected, setSelected] = useState(null)
  const markers = useRef([])
  const text = useRef(null)
  const panel = useRef(null)
  // The step button to focus again once the panel has moved to the next shift.
  const steppedBy = useRef(0)
  const current = shifts[selected]
  const highlights = findHighlights(current)
  const drafts = shifts.filter(isDraft).length

  function close() {
    markers.current[selected].focus({ preventScroll: true })
    setSelected(null)
  }

  function step(by) {
    if (!shifts[selected + by]) return
    steppedBy.current = by
    setSelected(selected + by)
  }

  useLayoutEffect(() => {
    let width = window.innerWidth
    const update = () => {
      alignMarkers(markers.current)
      if (selected === null) return
      placePanel(panel.current, markers.current[selected])
      // Phones also resize while scrolling, when their toolbars hide. Leave the text alone then.
      if (window.innerWidth !== width) bringIntoView(markers.current[selected], panel.current)
      width = window.innerWidth
    }
    update()
    window.addEventListener('resize', update)
    // The text also moves when the fonts arrive, after the first layout.
    const observer = new ResizeObserver(update)
    observer.observe(text.current)
    return () => {
      window.removeEventListener('resize', update)
      observer.disconnect()
    }
  }, [data, selected])

  useLayoutEffect(() => {
    if (selected === null) return
    const by = steppedBy.current
    steppedBy.current = 0
    if (by) {
      markers.current[selected].scrollIntoView({ block: 'center' })
      placePanel(panel.current, markers.current[selected])
      panel.current.querySelector(`[data-step="${by}"]`).focus({ preventScroll: true })
    }
    bringIntoView(markers.current[selected], panel.current)
  }, [selected])

  useEffect(() => {
    if (selected === null) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selected])

  const renderMarker = (shift) => {
    const index = shifts.indexOf(shift)
    const open = index === selected
    return (
      <button
        key={shift.id}
        ref={(element) => {
          markers.current[index] = element
        }}
        type="button"
        className="marker"
        aria-label={`Shift ${index + 1} of ${shifts.length}, ${isBroken(shift) ? 'without italics' : 'in italics'}`}
        aria-expanded={open}
        aria-controls={open ? 'reading' : undefined}
        onClick={() => (open ? close() : setSelected(index))}
      >
        <Paling broken={isBroken(shift)} />
      </button>
    )
  }

  return (
    <>
      <header>
        <Woodcut />
        <div className="title">
          <h1>Benjy Unscrambled</h1>
          <h2>April Seventh, 1928</h2>
          <p className="source">
            The first part of <cite>The Sound and the Fury</cite> by William Faulkner
          </p>
          <p>
            A mark in the margin shows where Benjy’s mind moves to another time. Select one to see
            the words that join the two moments.
          </p>
          <ul className="key" aria-label="The two marks">
            <li>
              <Paling /> The move is set in italics
            </li>
            <li>
              <Paling broken /> The move has no italics
            </li>
          </ul>
          {drafts > 0 && (
            <p className="draft">
              {drafts} of {shifts.length} readings{' '}
              {drafts === 1 ? 'is an unchecked draft' : 'are unchecked drafts'}.
            </p>
          )}
        </div>
      </header>
      <main ref={text}>
        {paragraphs.map((paragraph) => (
          <Fragment key={paragraph.number}>
            <Paragraph
              paragraph={paragraph}
              shifts={shifts.filter((shift) => shift.at.paragraph === paragraph.number)}
              highlights={highlights}
              renderMarker={renderMarker}
            />
            {/* The panel follows its paragraph so that Tab goes from the marker into it. */}
            {current?.at.paragraph === paragraph.number && (
              <Panel
                key={current.id}
                ref={panel}
                shift={current}
                position={selected + 1}
                total={shifts.length}
                onStep={step}
                onClose={close}
              />
            )}
          </Fragment>
        ))}
      </main>
    </>
  )
}
