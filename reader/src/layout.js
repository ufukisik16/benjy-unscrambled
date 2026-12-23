const GAP = 16
// As tall as a marker, so that touch targets never overlap.
const MARKER_SPACING = 44

/** Put each marker level with the line on which its shift begins. */
export function alignMarkers(markers) {
  let lowest = -Infinity
  for (const marker of markers) {
    let words = marker?.nextElementSibling
    // Two shifts can begin at the same word.
    while (words && markers.includes(words)) words = words.nextElementSibling
    const line = words && [...words.getClientRects()].find((rect) => rect.width > 0)
    if (!line) continue
    const origin = marker.offsetParent.getBoundingClientRect().top
    // Two shifts on one line would cover each other, so the second goes just below.
    const middle = Math.max(line.top + line.height / 2 - origin, lowest + MARKER_SPACING)
    marker.style.top = `${middle}px`
    lowest = middle
  }
}

function isSheet(panel) {
  return getComputedStyle(panel).position === 'fixed'
}

/**
 * Put a margin panel level with its shift, or higher if it would run off the screen. `covered` is
 * the height of the running head, which hides the top of the screen.
 */
export function placePanel(panel, marker, covered = 0) {
  if (isSheet(panel)) return
  const origin = panel.offsetParent?.getBoundingClientRect().top ?? 0
  const { top, bottom } = marker.getBoundingClientRect()
  let place = top
  if (bottom > covered && top < window.innerHeight) {
    place = Math.max(covered + GAP, Math.min(top, window.innerHeight - panel.offsetHeight - GAP))
  }
  // Only the wide layout reads this, so it cannot displace the sheet after a resize.
  panel.style.setProperty('--level', `${place - origin}px`)
}

/** Scroll only as far as needed to keep the marker clear of a sheet and of the running head. */
export function bringIntoView(marker, panel, covered = 0) {
  const sheet = isSheet(panel)
  if (!sheet && !covered) return
  const { top, bottom } = marker.getBoundingClientRect()
  const hidden = sheet ? bottom - (panel.getBoundingClientRect().top - GAP) : 0
  if (hidden > 0) window.scrollBy(0, hidden)
  else if (top < covered) window.scrollBy(0, top - covered - GAP)
}

/** Scroll until the words begin just below the running head, and so above any sheet. */
export function bringToTop(words, covered = 0) {
  window.scrollBy(0, words.getBoundingClientRect().top - covered - GAP)
}

/**
 * Keep the end of the help on the screen. It hangs from the running head, which is lower down
 * while the title page still shows above it.
 */
export function fitHelp(help) {
  const room = window.innerHeight - help.getBoundingClientRect().top - GAP
  // Only the wide layout reads this. With hardly any room, a few lines are better than none.
  help.style.setProperty('--room', `${Math.max(room, 200)}px`)
}
