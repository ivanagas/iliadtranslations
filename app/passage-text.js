// Prose comes as long paragraphs, verse as one line of text per line
const LONGEST_VERSE_LINE = 120
export const PROSE_WIDTH = 24
// Rough letter widths in Open Sans, in em. Close enough to choose a text size
// without measuring on the page, which would make the text jump on load.
const LETTER_WIDTHS = [
  [/[ iljI.,;:'’‘!|]/, 0.26],
  [/[frt()"“”-]/, 0.39],
  [/[mwMW]/, 0.88],
  [/[—\u2003]/, 1],
  [/[A-Z]/, 0.66],
]
const OTHER_LETTER_WIDTH = 0.57

function getLines(text) {
  return (text ?? '').split('\n')
}

export function isVerse(text) {
  return getLines(text).every((line) => line.length < LONGEST_VERSE_LINE)
}

function getLineWidth(line) {
  return [...line].reduce((total, letter) => (
    total + (LETTER_WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? OTHER_LETTER_WIDTH)
  ), 0)
}

// How wide a passage has to be, in em, for every line of verse to fit on one line
export function getPassageWidth(text) {
  if (!text || !isVerse(text)) return PROSE_WIDTH
  return Math.max(...getLines(text).map(getLineWidth))
}

export default function PassageText({ text }) {
  if (!text) return <p className='text-gray-600'>We don&apos;t have this passage yet.</p>

  // Prose wraps, so it can stay at full size
  const verse = isVerse(text)
  return (
    <p
      className={`passage leading-relaxed ${verse ? 'verse' : ''}`}
      style={{ '--passage-em': verse ? getPassageWidth(text) : 1 }}
    >
      {getLines(text).map((line, i) => (
        // An empty line still needs its height
        <span key={i} className='block'>{line || '\u00a0'}</span>
      ))}
    </p>
  )
}
