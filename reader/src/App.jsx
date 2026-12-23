import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Paling, { isBroken } from './Paling.jsx'
import Contents from './Contents.jsx'
import Help from './Help.jsx'
import Panel from './Panel.jsx'
import Seam, { Ending } from './Seam.jsx'
import Woodcut from './Woodcut.jsx'
import { alignMarkers, bringIntoView, bringToTop, fitHelp, placePanel } from './layout.js'
import { findStretches, followMemory, listMemories } from './memories.js'

/** The quotations of a shift that can be marked in the text, and what each is marked as. */
function findHighlights(shift) {
  if (!shift) return []
  return [
    { ...shift.trigger_at, kind: 'link' },
    { ...shift.answer_at, kind: 'link' },
    ...findEchoes(shift),
  ].filter((highlight) => highlight.paragraph)
}

function findEchoes(shift) {
  return [
    { ...shift.last_heard_at, kind: 'echo' },
    { ...shift.heard_again_at, kind: 'echo' },
  ].filter((highlight) => highlight.paragraph)
}

/** Cut part of a paragraph where its style changes, a shift begins, or a highlight starts or ends. */
function splitParagraph({ number, runs }, part, shifts, highlights) {
  const here = highlights.filter((highlight) => highlight.paragraph === number)
  const cuts = [
    part.start,
    part.end,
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
      if (start < part.start || start >= part.end) continue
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

function Paragraph({ paragraph, part, className, shifts, highlights, renderMarker }) {
  return (
    <p className={className} data-paragraph={paragraph.number}>
      {splitParagraph(paragraph, part, shifts, highlights).map((piece) => (
        <Fragment key={piece.start}>
          {shifts.filter((shift) => shift.at.start === piece.start).map(renderMarker)}
          <Piece {...piece} />
        </Fragment>
      ))}
    </p>
  )
}

/** Focus words that are not a control, so that Tab goes on from there. */
function focusText(element) {
  element.tabIndex = -1
  element.focus({ preventScroll: true })
}

export default function App({ data }) {
  const { paragraphs, shifts } = data
  const [selected, setSelected] = useState(null)
  // The followed memory, in an object so that choosing the same one again goes to its start.
  const [following, setFollowing] = useState(null)
  // Whether the followed memory's help is open.
  const [helping, setHelping] = useState(false)
  const markers = useRef([])
  const title = useRef(null)
  const head = useRef(null)
  const headName = useRef(null)
  const helpControl = useRef(null)
  const helpPanel = useRef(null)
  const text = useRef(null)
  const panel = useRef(null)
  // The step button to focus again once the panel has moved to the next shift.
  const steppedBy = useRef(0)
  // Where the reader should be once the page shows more or less of the text.
  const arrival = useRef(null)

  const stretches = findStretches(paragraphs, shifts)
  const memories = listMemories(stretches)
  const followed = following && followMemory(stretches, following.name)
  const help = following && data.memories?.find(({ name }) => name === following.name)
  const whole = paragraphs.map(({ number }) => ({ number, start: 0, end: Infinity }))
  const shown = followed ? followed.stretches : [{ parts: whole }]
  const leaps = followed
    ? followed.stretches.flatMap(({ shift }) => (shift ? [shift] : []))
    : shifts
  const current = shifts[selected]
  const highlights = [
    ...findHighlights(current),
    // The seams quote the words that return, so they stay marked while the memory is followed.
    ...(followed?.stretches.slice(1).flatMap(({ shift }) => findEchoes(shift)) ?? []),
  ]

  /** The height at the top of the screen that the running head covers. */
  const covered = () => head.current?.offsetHeight ?? 0

  function close() {
    markers.current[selected].focus({ preventScroll: true })
    setSelected(null)
  }

  function open(index) {
    setHelping(false)
    setSelected(index)
  }

  function toggleHelp() {
    setSelected(null)
    setHelping(!helping)
    helpControl.current.focus({ preventScroll: true })
  }

  function goTo(paragraph) {
    const words = text.current.querySelector(`[data-paragraph="${paragraph}"]`)
    bringToTop(words, covered())
    focusText(words)
  }

  function step(by) {
    const next = leaps[leaps.indexOf(current) + by]
    if (!next) return
    steppedBy.current = by
    setSelected(shifts.indexOf(next))
  }

  function isOnScreen(marker) {
    const { top, bottom } = marker.getBoundingClientRect()
    return top >= covered() && bottom <= window.innerHeight
  }

  /** Find something that both views show, and that is where the reader is looking. */
  function findPlace(opened) {
    if (opened !== null) return () => markers.current[opened]
    const top = covered()
    const focused = markers.current.indexOf(document.activeElement)
    if (focused >= 0 && isOnScreen(markers.current[focused])) return () => markers.current[focused]
    // A third of the way down, since the end of an earlier stretch can still show at the top.
    const line = top + (window.innerHeight - top) / 3
    if (title.current.getBoundingClientRect().bottom > line) return () => title.current
    const all = [...text.current.querySelectorAll('[data-paragraph]')]
    const reading = all.find((p) => p.getBoundingClientRect().bottom > line) ?? all.at(-1)
    // A stretch can begin inside its paragraph. Its marker is then at the same words in both views.
    const index = markers.current.findIndex((marker) => marker && reading.contains(marker))
    if (index >= 0) return () => markers.current[index]
    const { paragraph } = reading.dataset
    return () => text.current.querySelector(`[data-paragraph="${paragraph}"]`)
  }

  function changeView(next) {
    // Someone who has read on past the open leap is no longer there, so leaving closes it.
    const readOn = !next && selected !== null && !isOnScreen(markers.current[selected])
    const find = findPlace(readOn ? null : selected)
    if (readOn) setSelected(null)
    arrival.current = {
      find,
      top: find().getBoundingClientRect().top,
      focused: markers.current.indexOf(document.activeElement),
    }
    setHelping(false)
    setFollowing(next)
  }

  function followFromStart(name) {
    arrival.current = 'start'
    setSelected(null)
    setHelping(false)
    setFollowing({ name })
  }

  useLayoutEffect(() => {
    let width = window.innerWidth
    const update = () => {
      alignMarkers(markers.current)
      if (selected === null) return
      // Phones also resize while scrolling, when their toolbars hide. Leave the text alone then.
      if (window.innerWidth !== width) {
        bringIntoView(markers.current[selected], panel.current, covered())
      }
      placePanel(panel.current, markers.current[selected], covered())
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
  }, [data, selected, following])

  useLayoutEffect(() => {
    if (!helping) return
    const fit = () => fitHelp(helpPanel.current)
    fit()
    window.addEventListener('scroll', fit, { passive: true })
    window.addEventListener('resize', fit)
    return () => {
      window.removeEventListener('scroll', fit)
      window.removeEventListener('resize', fit)
    }
  }, [helping, following])

  useLayoutEffect(() => {
    if (selected === null) return
    const by = steppedBy.current
    steppedBy.current = 0
    if (by) {
      markers.current[selected].scrollIntoView({ block: 'center' })
      panel.current.querySelector(`[data-step="${by}"]`).focus({ preventScroll: true })
    }
    bringIntoView(markers.current[selected], panel.current, covered())
    // Last, because the panel moves with the text.
    placePanel(panel.current, markers.current[selected], covered())
  }, [selected])

  useLayoutEffect(() => {
    const arriving = arrival.current
    arrival.current = null
    if (!arriving) return
    if (arriving === 'start') {
      text.current.scrollIntoView({ block: 'start' })
      headName.current.focus({ preventScroll: true })
      return
    }
    // The text above has grown or shrunk. Put the reader's place back where it was.
    const place = arriving.find()
    window.scrollBy(0, place.getBoundingClientRect().top - arriving.top)
    // The control that changed the view is often gone, and the focus with it.
    if (!document.activeElement || document.activeElement === document.body) {
      const marker = markers.current[arriving.focused]
      if (marker) marker.focus({ preventScroll: true })
      else if (markers.current.includes(place)) place.focus({ preventScroll: true })
      else focusText(place === title.current ? text.current.querySelector('p') : place)
    }
    if (selected !== null) {
      bringIntoView(markers.current[selected], panel.current, covered())
      placePanel(panel.current, markers.current[selected], covered())
    }
  }, [following])

  useEffect(() => {
    if (selected === null && !following) return
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      if (selected !== null) close()
      else if (helping) toggleHelp()
      else changeView(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [selected, following, helping])

  const renderMarker = (shift) => {
    const index = shifts.indexOf(shift)
    const isOpen = index === selected
    return (
      <button
        key={shift.id}
        ref={(element) => {
          markers.current[index] = element
        }}
        type="button"
        className="marker"
        aria-label={`Shift ${index + 1} of ${shifts.length}, ${isBroken(shift) ? 'without italics' : 'in italics'}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'reading' : undefined}
        onClick={() => (isOpen ? close() : open(index))}
      >
        <Paling broken={isBroken(shift)} />
      </button>
    )
  }

  const renderPart = (part) => {
    const paragraph = paragraphs.find(({ number }) => number === part.number)
    const isHere = ({ at }) =>
      at.paragraph === part.number && at.start >= part.start && at.start < part.end
    return (
      <Fragment key={`${part.number}-${part.start}`}>
        <Paragraph
          paragraph={paragraph}
          part={part}
          className={part.start > 0 ? 'continued' : paragraph === paragraphs[0] ? 'opening' : undefined}
          shifts={leaps.filter(isHere)}
          highlights={highlights}
          renderMarker={renderMarker}
        />
        {/* The panel follows its paragraph so that Tab goes from the marker into it. */}
        {current && isHere(current) && (
          <Panel
            key={current.id}
            ref={panel}
            shift={current}
            position={selected + 1}
            total={shifts.length}
            isFirst={current === leaps[0]}
            isLast={current === leaps.at(-1)}
            onFollow={
              !following && stretches.some(({ shift, memory }) => shift === current && memory)
                ? () => changeView({ name: current.memory })
                : undefined
            }
            onStep={step}
            onClose={close}
          />
        )}
      </Fragment>
    )
  }

  return (
    <>
      <header ref={title}>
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
          {memories.length > 0 && (
            <Contents memories={memories} following={following?.name} onFollow={followFromStart} />
          )}
        </div>
      </header>
      {following && (
        <section ref={head} className="running-head" aria-label={`Following ${following.name}`}>
          <div>
            <p ref={headName} tabIndex={-1}>
              {following.name}
            </p>
            {help && (
              <button
                ref={helpControl}
                type="button"
                aria-expanded={helping}
                aria-controls={helping ? 'help' : undefined}
                onClick={toggleHelp}
              >
                What happens
              </button>
            )}
            {/* Here so that Tab goes from the control into it. */}
            {help && helping && <Help ref={helpPanel} memory={help} onGo={goTo} onClose={toggleHelp} />}
            <button
              type="button"
              aria-label="Return to the whole passage"
              onClick={() => changeView(null)}
            >
              Return<span className="rest"> to the whole passage</span>
            </button>
          </div>
        </section>
      )}
      <main ref={text}>
        {shown.flatMap(({ shift, interruptions, parts }) => [
          interruptions && <Seam key={shift.id} shift={shift} interruptions={interruptions} />,
          ...parts.map(renderPart),
        ])}
        {followed && <Ending cutOffBy={followed.cutOffBy} />}
      </main>
    </>
  )
}
