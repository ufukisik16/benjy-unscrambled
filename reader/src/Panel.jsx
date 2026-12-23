import { count } from './memories.js'

const DRAFT = 'Draft, unchecked'

export function isDraft(shift) {
  return shift.note?.startsWith(DRAFT) ?? false
}

function capitalise(text) {
  return text[0].toUpperCase() + text.slice(1)
}

/** Say how far on the words return, if both places are known. */
function heardAgain({ last_heard_at: last, heard_again_at: again }) {
  if (!last || !again || again.paragraph < last.paragraph) return 'Heard again'
  const between = again.paragraph - last.paragraph
  if (between === 0) return 'Heard again, in the same paragraph'
  return `Heard again, ${count(between, 'paragraph')} later`
}

function Quotation({ label, kind, words }) {
  return (
    <figure>
      <figcaption>{label}</figcaption>
      <blockquote>
        <span className={kind}>{words}</span>
      </blockquote>
    </figure>
  )
}

/** The words that were cut off and come back, if the reading names them. */
export function Returning({ shift }) {
  if (!shift.last_heard || !shift.heard_again) return null
  return (
    <div className="returning">
      <Quotation label="Last heard" kind="echo" words={shift.last_heard} />
      <Quotation label={heardAgain(shift)} kind="echo" words={shift.heard_again} />
    </div>
  )
}

export default function Panel({
  ref,
  shift,
  position,
  total,
  isFirst,
  isLast,
  onFollow,
  onStep,
  onClose,
}) {
  const draft = isDraft(shift)
  const note = draft ? shift.note.slice(DRAFT.length).replace(/^[\s.,:;]+/, '') : shift.note
  const kind = [
    shift.trigger_type && capitalise(shift.trigger_type),
    shift.confidence && `${capitalise(shift.confidence)} confidence`,
  ].filter(Boolean)

  return (
    <aside ref={ref} id="reading" className="panel" aria-label={`Shift ${position} of ${total}`}>
      <div className="reading">
        {shift.trigger || shift.answer ? (
          <div className="pair">
            {shift.trigger && <Quotation label="Before" kind="link" words={shift.trigger} />}
            {shift.trigger && shift.answer && <div className="broken-rule" />}
            {shift.answer && <Quotation label="After" kind="link" words={shift.answer} />}
          </div>
        ) : (
          <p className="no-link">
            {shift.trigger_type === 'unclear' ? 'No link found in the words' : 'No link named yet'}
          </p>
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
        <Returning shift={shift} />
        {draft && <p className="draft">Unchecked draft</p>}
        {note && <p className="note">{note}</p>}
      </div>
      <div className="controls">
        {onFollow && (
          <button type="button" className="follow" onClick={onFollow}>
            Follow {shift.memory}
          </button>
        )}
        {/* aria-disabled, unlike disabled, keeps the keyboard focus at the first and last shift. */}
        <button
          type="button"
          data-step="-1"
          aria-label="Previous shift"
          aria-disabled={isFirst}
          onClick={() => onStep(-1)}
        >
          Previous
        </button>
        <button
          type="button"
          data-step="1"
          aria-label="Next shift"
          aria-disabled={isLast}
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
