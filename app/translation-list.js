'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'

const PERIODS = [
  { label: 'Before 1900', matches: (year) => year < 1900 },
  { label: '1900–1999', matches: (year) => year >= 1900 && year < 2000 },
  { label: '2000 and later', matches: (year) => year >= 2000 },
]

// Each group returns the options a translation belongs to. Options are built
// from the data, so new translations (and new meters) show up automatically.
const GROUPS = [
  {
    key: 'form',
    label: 'Form',
    values: (t) => [t.tags.includes('verse') && 'Verse', t.tags.includes('prose') && 'Prose'].filter(Boolean),
  },
  {
    key: 'meter',
    label: 'Meter',
    values: (t) => t.meter ? [t.meter] : [],
  },
  {
    key: 'period',
    label: 'Published',
    values: (t) => PERIODS.filter((period) => period.matches(t.year)).map((period) => period.label),
    order: PERIODS.map((period) => period.label),
  },
  {
    key: 'more',
    label: 'More',
    values: (t) => [t.tags.includes('free') && 'Free online', t.odyssey && 'Also translated the Odyssey'].filter(Boolean),
    // Every selected option must match, unlike the groups above
    matchAll: true,
  },
]

const SORTS = {
  default: { label: 'Default order' },
  newest: { label: 'Newest first', compare: (a, b) => b.year - a.year },
  oldest: { label: 'Oldest first', compare: (a, b) => a.year - b.year },
  name: { label: 'Translator name', compare: (a, b) => lastName(a).localeCompare(lastName(b)) },
}

const NO_FILTERS = Object.fromEntries(GROUPS.map((group) => [group.key, []]))

function lastName(t) {
  return t.translator.split(' ').at(-1)
}

function matchesGroup(group, t, selected) {
  if (selected.length === 0) return true
  const values = group.values(t)
  return group.matchAll
    ? selected.every((option) => values.includes(option))
    : selected.some((option) => values.includes(option))
}

function matchesFilters(t, filters) {
  return GROUPS.every((group) => matchesGroup(group, t, filters[group.key]))
}

function toggle(group, filters, option) {
  const selected = filters[group.key]
  return {
    ...filters,
    [group.key]: selected.includes(option)
      ? selected.filter((value) => value !== option)
      : [...selected, option],
  }
}

function getOptions(group, translations) {
  const options = [...new Set(translations.flatMap(group.values))]
  return group.order ? group.order.filter((option) => options.includes(option)) : options
}

// The number of translations an option matches, given the other groups' filters
function countFor(group, option, translations, filters) {
  const selected = group.matchAll ? [...filters[group.key], option] : [option]
  return translations.filter((t) => matchesFilters(t, { ...filters, [group.key]: selected })).length
}

export default function TranslationList({ translations }) {
  const [filters, setFilters] = useState(NO_FILTERS)
  const [sort, setSort] = useState('default')

  // Restore filters from the URL so a filtered list can be shared
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setFilters(Object.fromEntries(GROUPS.map((group) => {
      const options = getOptions(group, translations)
      return [group.key, params.getAll(group.key).filter((option) => options.includes(option))]
    })))
    if (Object.hasOwn(SORTS, params.get('sort') ?? '')) setSort(params.get('sort'))
  }, [translations])

  const update = (newFilters, newSort) => {
    setFilters(newFilters)
    setSort(newSort)

    // Keep unrelated params, such as utm tags
    const params = new URLSearchParams(window.location.search)
    GROUPS.forEach((group) => {
      params.delete(group.key)
      newFilters[group.key].forEach((option) => params.append(group.key, option))
    })
    params.delete('sort')
    if (newSort !== 'default') params.set('sort', newSort)
    const query = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
  }

  const hasFilters = GROUPS.some((group) => filters[group.key].length > 0)
  const visible = translations.filter((t) => matchesFilters(t, filters))
  if (SORTS[sort].compare) visible.sort(SORTS[sort].compare)

  return (
    <div>
      {GROUPS.map((group) => (
        <div key={group.key} role='group' aria-label={group.label} className='mb-3 sm:flex sm:items-baseline'>
          <div className='text-base mb-1 sm:w-24 sm:shrink-0'>{group.label}</div>
          <div className='flex flex-wrap gap-2'>
            {getOptions(group, translations).map((option) => {
              const isSelected = filters[group.key].includes(option)
              const count = countFor(group, option, translations, filters)
              return (
                <button
                  key={option}
                  type='button'
                  aria-pressed={isSelected}
                  disabled={count === 0 && !isSelected}
                  onClick={() => update(toggle(group, filters, option), sort)}
                  className={`text-base border-2 rounded-md px-3 py-1 disabled:opacity-40 ${isSelected ? 'border-red-900 bg-gray-100' : 'border-gray-300 enabled:hover:bg-gray-100'}`}
                >
                  {option} ({count})
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 my-5 text-base'>
        <label>
          Sort by{' '}
          <select
            value={sort}
            onChange={(e) => update(filters, e.target.value)}
            className='border-2 border-gray-300 hover:bg-gray-100 rounded-md py-1'
          >
            {Object.entries(SORTS).map(([key, { label }]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <span aria-live='polite'>{visible.length} of {translations.length} translations</span>
        {hasFilters && (
          <button type='button' onClick={() => update(NO_FILTERS, sort)} className='underline hover:text-red-900'>
            Clear filters
          </button>
        )}
      </div>
      {visible.length === 0 && <p>No translations match these filters.</p>}
      <ul className='grid sm:grid-cols-2 gap-x-4 gap-y-2'>
        {visible.map((t) => (
          <li key={t.slug}>
            <Link href={`/details/${t.slug}`} className='underline hover:text-red-900'>
              {t.translator}
            </Link>
            <div className='text-sm text-gray-600'>
              {[t.year, t.meter || GROUPS[0].values(t).join(' and ')].filter(Boolean).join(' · ')}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
