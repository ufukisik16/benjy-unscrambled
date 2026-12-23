import { nameInSentence, ordinal, placeEvents } from './memories.js'

/** A place in the telling. The first is spelled out, since it is the one that surprises. */
function Place({ number }) {
  return number === 1 ? <i>first</i> : number
}

/** What happens in a memory: a summary, and its events in the order they happened. */
export default function Help({ ref, memory, onGo, onClose }) {
  const { events, inOrder } = placeEvents(memory.events)

  return (
    <aside
      ref={ref}
      id="help"
      className="panel help"
      aria-label={`What happens in ${nameInSentence(memory.name)}`}
    >
      <div className="reading">
        <p>{memory.summary}</p>
        {inOrder ? (
          <p className="in-order">Told in the order it happened.</p>
        ) : (
          <p className="column" aria-hidden="true">
            told
          </p>
        )}
        <ol>
          {events.map(({ what, tellings }, index) => (
            <li key={index}>
              {tellings.length === 1 ? (
                <button type="button" className="event" onClick={() => onGo(tellings[0].paragraph)}>
                  <span>{index + 1}</span>{' '}
                  <span className="what">
                    {what}
                    {!inOrder && (
                      <span className="unseen"> Told {ordinal(tellings[0].place)}.</span>
                    )}
                  </span>
                  {!inOrder && (
                    <span className="place" aria-hidden="true">
                      <Place number={tellings[0].place} />
                    </span>
                  )}
                </button>
              ) : (
                <div className="event">
                  <span>{index + 1}</span>{' '}
                  <span id={`event-${index}`} className="what">
                    {what}
                  </span>
                  <span className="places">
                    {tellings.map(({ place, paragraph }, i) => (
                      <button
                        key={place}
                        type="button"
                        aria-label={`Go to where it is told, ${ordinal(place)}`}
                        aria-describedby={`event-${index}`}
                        onClick={() => onGo(paragraph)}
                      >
                        <span className="place">
                          <Place number={place} />
                        </span>
                        {i < tellings.length - 1 && ', '}
                      </button>
                    ))}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="controls">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </aside>
  )
}
