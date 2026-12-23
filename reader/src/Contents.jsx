/** The memories, set like the contents page of a book. */
export default function Contents({ memories, following, onFollow }) {
  return (
    <nav className="contents" aria-labelledby="contents">
      <h3 id="contents">Follow one memory, or the present</h3>
      <p className="column" aria-hidden="true">
        stretches
      </p>
      <ul>
        {memories.map(({ name, total }) => (
          <li key={name}>
            <button
              type="button"
              aria-label={`${name}, ${total} ${total === 1 ? 'stretch' : 'stretches'}`}
              aria-current={name === following || undefined}
              onClick={() => onFollow(name)}
            >
              <span className="name">{name}</span>
              <span className="leader" />
              <span>{total}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
