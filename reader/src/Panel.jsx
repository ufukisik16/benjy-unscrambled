const DRAFT = 'Draft, unchecked'

export function isDraft(shift) {
  return shift.note?.startsWith(DRAFT) ?? false
}

function capitalise(text) {
  return text[0].toUpperCase() + text.slice(1)
}

export default function Panel({ ref, shift, position, total, onStep, onClose }) {
  const draft = isDraft(shift)
  const note = draft ? shift.note.slice(DRAFT.length).replace(/^[\s.,:;]+/, '') : shift.note
  const kind = [
    shift.trigger_type && capitalise(shift.trigger_type),
    shift.confidence && `${capitalise(shift.confidence)} confidence`,
  ].filter(Boolean)

  return (
    <aside ref={ref} id="reading" className="panel" aria-label={`Shift ${position} of ${total}`}>
      <div className="reading">
        {shift.trigger ? (
          <blockquote>{shift.trigger}</blockquote>
        ) : (
          <p className="no-trigger">No trigger named</p>
        )}
        {(shift.from || shift.to) && (
          <dl>
            {shift.from && (
              <div>
                <dt>from</dt>
                <dd>{shift.from}</dd>
              </div>
            )}
            {shift.to && (
              <div>
                <dt>to</dt>
                <dd>{shift.to}</dd>
              </div>
            )}
          </dl>
        )}
        {kind.length > 0 && <p className="quiet">{kind.join(' · ')}</p>}
        {draft && <p className="draft">Unchecked draft</p>}
        {note && <p className="note">{note}</p>}
      </div>
      <div className="controls">
        {/* aria-disabled, unlike disabled, keeps the keyboard focus at the first and last shift. */}
        <button
          type="button"
          data-step="-1"
          aria-label="Previous shift"
          aria-disabled={position === 1}
          onClick={() => onStep(-1)}
        >
          Previous
        </button>
        <button
          type="button"
          data-step="1"
          aria-label="Next shift"
          aria-disabled={position === total}
          onClick={() => onStep(1)}
        >
          Next
        </button>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </aside>
  )
}
