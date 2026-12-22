import { alignMarkers } from './layout.js'

test('markers of shifts that begin at the same word stay apart and do not drift', () => {
  document.body.innerHTML = '<p><button></button><button></button><span>Tea</span></p>'
  const markers = [...document.querySelectorAll('button')]
  // jsdom has no layout, so give the line and the page a position.
  document.querySelector('span').getClientRects = () => [{ top: 90, height: 20, width: 50 }]
  for (const marker of markers) {
    Object.defineProperty(marker, 'offsetParent', { value: document.body })
  }
  for (let run = 0; run < 3; run++) {
    alignMarkers(markers)
    expect(markers.map((marker) => marker.style.top)).toEqual(['100px', '144px'])
  }
})
