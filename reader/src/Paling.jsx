/** Whether the text gives no sign, by italics, that the time changes here. */
export function isBroken(shift) {
  return shift.signalled_by === 'none'
}

/** The mark in the margin: a pair of palings, or a pair with one snapped through. */
export default function Paling({ broken = false }) {
  return (
    <svg className={broken ? 'paling broken' : 'paling'} viewBox="0 0 20 26" aria-hidden="true">
      <path d="M3.1 25.2 2.8 5.1 5.2 1 7.9 4.8 7.7 25.4Z" />
      {broken ? (
        <path d="M12.2 25.3 12 17.4 13.6 18.6 14.7 15.1 16.9 16.6 16.8 25.1ZM13.3 12.9 12.6 5.4 15.6 1.2 18.6 3.9 19.3 10.7 17.3 9.8 15.9 13.6Z" />
      ) : (
        <path d="M12.3 25.4 12.2 4.7 14.4 1.3 17.1 5.2 16.9 25.1Z" />
      )}
    </svg>
  )
}
