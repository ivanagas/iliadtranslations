// Prose comes as long paragraphs, verse as one line of text per line
const LONGEST_VERSE_LINE = 120

export default function PassageText({ text }) {
  if (!text) return <p className='text-gray-600'>We don&apos;t have this passage yet.</p>

  const lines = text.split('\n')
  const isVerse = lines.every((line) => line.length < LONGEST_VERSE_LINE)

  // Indent the part of a verse line that wraps, so line breaks stay clear in narrow columns
  return (
    <p className='leading-relaxed'>
      {lines.map((line, i) => (
        <span key={i} className={isVerse ? 'block pl-6 -indent-6' : 'block'}>{line}</span>
      ))}
    </p>
  )
}
