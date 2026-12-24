'use client'
import { useRef, useState } from 'react'
import PassageText from './passage-text'
import TranslationPicker from './translation-picker'
import { CollapsibleFilters, NO_FILTERS, SORTS, describe, matchesFilters } from './translation-filters'

const STARTING_PAIR = ['fagles', 'wilson']
const MIN_COLUMNS = 2
const MAX_COLUMNS = 4
const FIRST_SHOWN = 10

const VIEWS = {
  columns: 'Side by side',
  all: 'All translations',
}

// Small screens swipe between columns. Two columns fit side by side sooner
// than three or four. Panels are full screen until the columns stop scrolling,
// because a scrolling row would cut them off.
const TWO_COLUMNS = {
  row: 'md:grid md:grid-cols-2 md:gap-8 md:max-w-6xl md:mx-auto md:overflow-visible md:pb-0',
  column: 'md:w-auto',
  panel: 'md:absolute md:inset-auto md:top-full md:mt-1 md:h-[30rem] md:w-[26rem] md:border-2 md:border-gray-300 md:rounded-md md:shadow-lg',
  left: 'md:left-0',
  right: 'md:right-0',
}
const MORE_COLUMNS = {
  row: 'lg:grid lg:gap-8 lg:mx-auto lg:overflow-visible lg:pb-0',
  column: 'lg:w-auto lg:text-base',
  panel: 'lg:absolute lg:inset-auto lg:top-full lg:mt-1 lg:h-[30rem] lg:w-[26rem] lg:border-2 lg:border-gray-300 lg:rounded-md lg:shadow-lg',
  left: 'lg:left-0',
  right: 'lg:right-0',
}
const LAYOUTS = {
  2: TWO_COLUMNS,
  3: { ...MORE_COLUMNS, row: `${MORE_COLUMNS.row} lg:grid-cols-3 lg:max-w-7xl` },
  4: { ...MORE_COLUMNS, row: `${MORE_COLUMNS.row} lg:grid-cols-4 lg:max-w-[100rem]` },
}

export default function CompareTranslations({ translations }) {
  const passages = Object.keys(translations[0].quotes)
  const [passage, setPassage] = useState(passages[0])
  const [view, setView] = useState('columns')
  const [columns, setColumns] = useState(STARTING_PAIR)
  // The starting pair is our choice, so it only becomes pins once someone changes it
  const [hasChosen, setHasChosen] = useState(false)
  const [pins, setPins] = useState([])
  const sectionRef = useRef(null)

  const changeColumns = (newColumns) => {
    setColumns(newColumns)
    setHasChosen(true)
  }

  const changeView = (newView) => {
    if (newView === view) return
    if (newView === 'all') {
      setPins(hasChosen ? columns : [])
    } else if (pins.length > 0) {
      // A single pin still needs something to be compared with
      const others = columns.filter((slug) => !pins.includes(slug))
      changeColumns([...pins, ...others].slice(0, Math.max(pins.length, MIN_COLUMNS)))
    }
    setView(newView)
  }

  return (
    <div ref={sectionRef} className='scroll-mt-4'>
      <div className='max-w-2xl mx-auto'>
        <div role='group' aria-label='View' className='flex gap-6 mb-4'>
          {Object.entries(VIEWS).map(([key, label]) => (
            <button
              key={key}
              type='button'
              aria-pressed={view === key}
              onClick={() => changeView(key)}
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
        <SideBySide translations={translations} passage={passage} columns={columns} onChange={changeColumns} />
      ) : (
        <AllTranslations
          translations={translations}
          passage={passage}
          pins={pins}
          onPinsChange={setPins}
          onCompare={() => {
            changeView('columns')
            sectionRef.current.scrollIntoView()
          }}
        />
      )}
    </div>
  )
}

function SideBySide({ translations, passage, columns, onChange }) {
  const rowRef = useRef(null)
  const layout = LAYOUTS[columns.length]

  const add = (slug) => {
    onChange([...columns, slug])
    // The button sits below the passages, so bring the top of the new column
    // into view. On small screens this also swipes to it.
    requestAnimationFrame(() => {
      rowRef.current?.lastElementChild.querySelector('button').scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    })
  }

  return (
    <div>
      <div ref={rowRef} className={`relative flex gap-6 mt-6 pb-3 overflow-x-auto snap-x snap-mandatory ${layout.row}`}>
        {columns.map((slug, index) => {
          const t = translations.find((translation) => translation.slug === slug)
          return (
            <div key={slug} className={`w-[85%] shrink-0 snap-start min-w-0 ${layout.column}`}>
              <div className='flex items-start gap-2 mb-3'>
                <div className='min-w-0 grow'>
                  <TranslationPicker
                    translations={translations}
                    value={slug}
                    taken={columns.filter((other) => other !== slug)}
                    onPick={(picked) => onChange(columns.map((other) => other === slug ? picked : other))}
                    label={`Change ${t.translator}`}
                    buttonClassName='flex w-full items-center justify-between gap-3 px-3 py-2 text-left'
                    panelClassName={`${layout.panel} ${index < columns.length / 2 ? layout.left : layout.right}`}
                  >
                    <span className='min-w-0'>
                      <span className={`block truncate ${columns.length > 2 ? 'text-xl' : 'text-2xl'}`}>{t.translator}</span>
                      <span className='block text-sm text-gray-600'>{describe(t)}</span>
                    </span>
                    <span aria-hidden='true'>▾</span>
                  </TranslationPicker>
                </div>
                {columns.length > MIN_COLUMNS && (
                  <button
                    type='button'
                    aria-label={`Remove ${t.translator}`}
                    onClick={() => onChange(columns.filter((other) => other !== slug))}
                    className='px-1 text-2xl text-gray-600 hover:text-red-900'
                  >
                    ×
                  </button>
                )}
              </div>
              <PassageText text={t.quotes[passage]} />
            </div>
          )
        })}
      </div>
      {columns.length < MAX_COLUMNS && (
        <div className='flex justify-center mt-6'>
          <TranslationPicker
            translations={translations}
            taken={columns}
            onPick={add}
            label='Add a translation'
            buttonClassName='text-base px-3 py-2'
            panelClassName='md:absolute md:inset-auto md:top-full md:left-1/2 md:-translate-x-1/2 md:mt-1 md:h-[30rem] md:w-[26rem] md:border-2 md:border-gray-300 md:rounded-md md:shadow-lg'
          >
            + Add a translation
          </TranslationPicker>
        </div>
      )}
    </div>
  )
}

function AllTranslations({ translations, passage, pins, onPinsChange, onCompare }) {
  const [filters, setFilters] = useState(NO_FILTERS)
  const [sort, setSort] = useState('default')
  const [showAll, setShowAll] = useState(false)

  const matching = translations.filter((t) => matchesFilters(t, filters))
  if (SORTS[sort].compare) matching.sort(SORTS[sort].compare)
  const visible = showAll ? matching : matching.slice(0, FIRST_SHOWN)
  const isFull = pins.length >= MAX_COLUMNS

  const names = pins.map((slug) => translations.find((t) => t.slug === slug).translator)

  return (
    <div className='max-w-2xl mx-auto mt-6'>
      <CollapsibleFilters translations={translations} filters={filters} onChange={setFilters}>
        <label>
          Sort by{' '}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className='border-2 border-gray-300 hover:bg-gray-100 rounded-md py-1'
          >
            {Object.entries(SORTS).map(([key, { label }]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <span aria-live='polite'>{matching.length} of {translations.length} translations</span>
      </CollapsibleFilters>
      <p className='text-base text-gray-600 mt-3'>Pin up to {MAX_COLUMNS} you like, then compare them side by side.</p>
      {matching.length === 0 && <p className='mt-5'>No translations match these filters.</p>}
      <ul>
        {visible.map((t) => {
          const isPinned = pins.includes(t.slug)
          return (
            <li key={t.slug} className='py-5 border-b-2 border-gray-300'>
              <div className='flex items-start justify-between gap-4 mb-2'>
                <div>
                  <h3 className='text-2xl'>{t.translator}</h3>
                  <div className='text-sm text-gray-600'>{describe(t)}</div>
                </div>
                <button
                  type='button'
                  aria-pressed={isPinned}
                  aria-label={`Pin ${t.translator}`}
                  disabled={isFull && !isPinned}
                  onClick={() => onPinsChange(isPinned ? pins.filter((slug) => slug !== t.slug) : [...pins, t.slug])}
                  className={`shrink-0 text-base border-2 rounded-md px-3 py-1 disabled:opacity-40 ${isPinned ? 'border-red-900 bg-gray-100' : 'border-gray-300 enabled:hover:bg-gray-100'}`}
                >
                  {isPinned ? '✓ Pinned' : 'Pin'}
                </button>
              </div>
              <PassageText text={t.quotes[passage]} />
            </li>
          )
        })}
      </ul>
      {visible.length < matching.length && (
        <button
          type='button'
          onClick={() => setShowAll(true)}
          className='mt-5 text-base border-2 border-gray-300 hover:bg-gray-100 rounded-md px-3 py-2'
        >
          Show {matching.length - visible.length} more
        </button>
      )}
      {pins.length > 0 && (
        <div className='sticky bottom-0 z-10 mt-5 flex items-center justify-between gap-4 bg-white border-t-2 border-red-900 py-3 text-base'>
          <div className='min-w-0'>
            <div aria-live='polite'>
              {pins.length} of {MAX_COLUMNS} pinned{' '}
              <button type='button' onClick={() => onPinsChange([])} className='underline hover:text-red-900'>Clear</button>
            </div>
            <div className='truncate text-sm text-gray-600'>{names.join(', ')}</div>
          </div>
          {pins.length < MIN_COLUMNS ? (
            <span className='shrink-0 text-gray-600'>Pin one more</span>
          ) : (
            <button type='button' onClick={onCompare} className='shrink-0 border-2 border-red-900 hover:bg-gray-100 rounded-md px-3 py-2'>
              Compare
            </button>
          )}
        </div>
      )}
    </div>
  )
}
