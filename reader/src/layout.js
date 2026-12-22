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

/** Put a margin panel level with its shift, or higher if it would run off the screen. */
export function placePanel(panel, marker) {
  if (isSheet(panel)) return
  const origin = panel.offsetParent?.getBoundingClientRect().top ?? 0
  const { top, bottom } = marker.getBoundingClientRect()
  let place = top
  if (bottom > 0 && top < window.innerHeight) {
    place = Math.max(GAP, Math.min(top, window.innerHeight - panel.offsetHeight - GAP))
  }
  // Only the wide layout reads this, so it cannot displace the sheet after a resize.
  panel.style.setProperty('--level', `${place - origin}px`)
}

/** Scroll only as far as needed to keep the marker clear of a panel at the bottom. */
export function bringIntoView(marker, panel) {
  if (!isSheet(panel)) return
  const { top, bottom } = marker.getBoundingClientRect()
  const hidden = bottom - (panel.getBoundingClientRect().top - GAP)
  if (hidden > 0) window.scrollBy(0, hidden)
  else if (top < 0) window.scrollBy(0, top - GAP)
}
