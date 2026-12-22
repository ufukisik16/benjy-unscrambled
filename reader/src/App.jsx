import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Panel, { isDraft } from './Panel.jsx'
import { alignMarkers, bringIntoView, placePanel } from './layout.js'

/** Cut a paragraph where its style changes, a shift begins, or the trigger starts or ends. */
function splitParagraph({ number, runs }, shifts, trigger) {
  const marked = trigger?.paragraph === number ? trigger : null
  const cuts = shifts.map((shift) => shift.at.start)
  if (marked) cuts.push(marked.start, marked.end)

  const pieces = []
  let runStart = 0
  for (const { text, italic } of runs) {
    const runEnd = runStart + text.length
    const inside = cuts.filter((cut) => cut > runStart && cut < runEnd)
    const edges = [...new Set([runStart, ...inside, runEnd])].sort((a, b) => a - b)
    for (let i = 0; i < edges.length - 1; i++) {
      const start = edges[i]
      pieces.push({
        start,
        text: text.slice(start - runStart, edges[i + 1] - runStart),
        italic,
        marked: marked !== null && start >= marked.start && start < marked.end,
      })
    }
    runStart = runEnd
  }
  return pieces
}

function Piece({ text, italic, marked }) {
  const words = italic ? <i>{text}</i> : <span>{text}</span>
  return marked ? <mark>{words}</mark> : words
}

function Paragraph({ paragraph, shifts, trigger, renderMarker }) {
  return (
    <p>
      {splitParagraph(paragraph, shifts, trigger).map((piece) => (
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
  const panel = useRef(null)
  // The step button to focus again once the panel has moved to the next shift.
  const steppedBy = useRef(0)
  const current = shifts[selected]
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
    return () => window.removeEventListener('resize', update)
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
        aria-label={`Shift ${index + 1} of ${shifts.length}`}
        aria-expanded={open}
        aria-controls={open ? 'reading' : undefined}
        onClick={() => (open ? close() : setSelected(index))}
      />
    )
  }

  return (
    <>
      <header>
        <h1>Benjy Unscrambled</h1>
        <h2>April Seventh, 1928</h2>
        <p>
          A mark in the margin shows where Benjy’s mind moves to another time. Select one to see
          what sets it off.
        </p>
        {drafts > 0 && (
          <p>
            {drafts} of {shifts.length} readings{' '}
            {drafts === 1 ? 'is an unchecked draft' : 'are unchecked drafts'}.
          </p>
        )}
      </header>
      <main>
        {paragraphs.map((paragraph) => (
          <Fragment key={paragraph.number}>
            <Paragraph
              paragraph={paragraph}
              shifts={shifts.filter((shift) => shift.at.paragraph === paragraph.number)}
              trigger={current?.trigger_at}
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
