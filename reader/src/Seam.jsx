import { Returning } from './Panel.jsx'
import { count, nameInSentence } from './memories.js'

/** What lies between two stretches of the followed memory, and the words that return. */
export default function Seam({ shift, interruptions }) {
  const cutIn = interruptions.map(
    ({ memory, paragraphs }) => `${nameInSentence(memory)}, ${count(paragraphs, 'paragraph')}`,
  )
  return (
    <div className="seam" role="note">
      {cutIn.length > 0 ? (
        <p>Cut off by {cutIn.join('; ')}.</p>
      ) : (
        <>
          <p>{shift.to ? 'Nothing cuts in, but the time moves' : 'Nothing cuts in here.'}</p>
          {shift.to && (
            <dl>
              <div>
                <dt>to</dt>
                <dd>{shift.to}</dd>
              </div>
            </dl>
          )}
        </>
      )}
      <Returning shift={shift} />
    </div>
  )
}

/** What comes after the last stretch of the followed memory. */
export function Ending({ cutOffBy }) {
  return (
    <div className="seam" role="note">
      <p>
        {cutOffBy
          ? `Cut off by ${nameInSentence(cutOffBy.memory)}, for the last time in this passage.`
          : 'The passage ends here.'}
      </p>
    </div>
  )
}
