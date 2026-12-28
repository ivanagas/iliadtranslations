'use client'
import { useRef, useState } from 'react'
import PassageText, { PROSE_WIDTH, getPassageWidth, isVerse } from './passage-text'
import TranslationPicker from './translation-picker'
import { CollapsibleFilters, ControlPanel, NO_FILTERS, ResultCount, SORTS, describe, matchesFilters } from './translation-filters'

const STARTING_PAIR = ['fagles', 'wilson']
const MIN_COLUMNS = 2
const MAX_COLUMNS = 4
const FIRST_SHOWN = 10

const VIEWS = {
  columns: 'Side by side',
  all: 'All translations',
}

export default function CompareTranslations({ translations }) {
  const passages = Object.keys(translations[0].quotes)
  const [passage, setPassage] = useState(passages[0])
  const [view, setView] = useState('columns')
  const [columns, setColumns] = useState(STARTING_PAIR)

  return (
    <div>
      <div className='max-w-2xl mx-auto'>
        <div role='group' aria-label='View' className='flex gap-6 mb-4'>
          {Object.entries(VIEWS).map(([key, label]) => (
            <button
              key={key}
              type='button'
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={`border-b-2 pb-1 ${view === key ? 'border-red-900' : 'border-transparent text-gray-600 hover:border-gray-300'}`}
            >
              {label}{key === 'all' && ` (${translations.length})`}
            </button>
          ))}
        </div>
        <div role='group' aria-label='Passage' className='flex flex-wrap gap-2'>
          {passages.map((option) => (
            <button
              key={option}
              type='button'
              aria-pressed={passage === option}
              onClick={() => setPassage(option)}
              className={`text-base border-2 rounded-md px-3 py-2 plausible-event-name=Compare+Click ${passage === option ? 'border-red-900' : 'border-gray-300 hover:bg-gray-100'}`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      {view === 'columns' ? (
        <SideBySide translations={translations} passage={passage} columns={columns} onChange={setColumns} />
      ) : (
        <AllTranslations translations={translations} passage={passage} />
      )}
    </div>
  )
}

function SideBySide({ translations, passage, columns, onChange }) {
  const rowRef = useRef(null)
  const shown = columns.map((slug) => translations.find((t) => t.slug === slug))
  const widths = shown.map((t) => getPassageWidth(t.quotes[passage]))

  const add = (slug) => {
    onChange([...columns, slug])
    // The button sits below the passages, so bring the top of the new column
    // into view. On small screens this also swipes to it.
    requestAnimationFrame(() => {
      rowRef.current?.lastElementChild.querySelector('button').scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    })
  }

  return (
    // The pickers' panels are placed inside this element
    <div className='relative'>
      {/* A long line can fill the screen and hide that there is more to the side */}
      <p className='md:hidden mt-6 -mb-3 text-base text-gray-600'>Swipe to compare {columns.length} translations</p>
      <div
        ref={rowRef}
        className='passage-columns mt-6 pb-3'
        style={{
          '--columns': columns.length,
          '--columns-em': widths.reduce((total, width) => total + width, 0),
          '--column-widths': shown.map((t) => (
            isVerse(t.quotes[passage]) ? 'minmax(max-content, 1fr)' : `minmax(${PROSE_WIDTH}em, 1fr)`
          )).join(' '),
          // Two columns look lost across a wide screen, more need all of it
          '--max-width': columns.length > 2 ? '120rem' : '76rem',
        }}
      >
        {shown.map((t) => (
          <div key={t.slug}>
            {/* No width of its own, so a long name can't widen the column */}
            <div className='flex w-0 min-w-full items-start gap-2 mb-3'>
              <div className='min-w-0 grow'>
                <TranslationPicker
                  translations={translations}
                  value={t.slug}
                  taken={columns.filter((slug) => slug !== t.slug)}
                  onPick={(picked) => onChange(columns.map((slug) => slug === t.slug ? picked : slug))}
                  label={`Change ${t.translator}`}
                  className='flex w-full items-center justify-between gap-3 px-3 py-2 text-left'
                >
                  <span className='min-w-0'>
                    <span className={`block truncate ${columns.length > 2 ? 'text-xl' : 'text-2xl'}`}>{t.translator}</span>
                    <span className='block text-sm text-gray-600'>{describe(t)}</span>
                  </span>
                  <span aria-hidden='true' className='text-lg'>▾</span>
                </TranslationPicker>
              </div>
              {columns.length > MIN_COLUMNS && (
                <button
                  type='button'
                  aria-label={`Remove ${t.translator}`}
                  onClick={() => onChange(columns.filter((slug) => slug !== t.slug))}
                  className='px-1 text-2xl text-gray-600 hover:text-red-900'
                >
                  ×
                </button>
              )}
            </div>
            <PassageText text={t.quotes[passage]} />
            {/* No width of its own, so the note can't widen the column */}
            {t.passageNote && <p className='w-0 min-w-full mt-3 text-sm text-gray-600'>{t.passageNote}</p>}
          </div>
        ))}
      </div>
      {columns.length < MAX_COLUMNS && (
        <div className='flex justify-center mt-6'>
          <TranslationPicker
            translations={translations}
            taken={columns}
            onPick={add}
            label='Add a translation'
            className='text-base px-3 py-2'
          >
            + Add a translation
          </TranslationPicker>
        </div>
      )}
    </div>
  )
}

function AllTranslations({ translations, passage }) {
  const [filters, setFilters] = useState(NO_FILTERS)
  const [sort, setSort] = useState('default')
  const [showAll, setShowAll] = useState(false)

  const matching = translations.filter((t) => matchesFilters(t, filters))
  if (SORTS[sort].compare) matching.sort(SORTS[sort].compare)
  const visible = showAll ? matching : matching.slice(0, FIRST_SHOWN)

  return (
    <div className='max-w-2xl mx-auto mt-6'>
      <ControlPanel sort={sort} onSortChange={setSort}>
        <CollapsibleFilters translations={translations} filters={filters} onChange={setFilters} />
      </ControlPanel>
      <ResultCount
        visible={matching.length}
        total={translations.length}
        filters={filters}
        onClear={() => setFilters(NO_FILTERS)}
      />
      {matching.length === 0 && <p>No translations match these filters.</p>}
      <ul>
        {visible.map((t) => (
          <li key={t.slug} className='py-5 border-t-2 border-gray-300'>
            <h3 className='text-2xl'>{t.translator}</h3>
            <div className='text-sm text-gray-600 mb-2'>{describe(t)}</div>
            <div className='overflow-x-auto'>
              <PassageText text={t.quotes[passage]} />
            </div>
            {t.passageNote && <p className='mt-3 text-sm text-gray-600'>{t.passageNote}</p>}
          </li>
        ))}
      </ul>
      {visible.length < matching.length && (
        <button
          type='button'
          onClick={() => setShowAll(true)}
          className='text-base border-2 border-gray-300 hover:bg-gray-100 rounded-md px-3 py-2'
        >
          Show {matching.length - visible.length} more
        </button>
      )}
    </div>
  )
}
