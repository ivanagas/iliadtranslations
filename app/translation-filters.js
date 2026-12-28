'use client'
import { useState } from 'react'

const PERIODS = [
  { label: 'Before 1900', matches: (year) => year < 1900 },
  { label: '1900–1999', matches: (year) => year >= 1900 && year < 2000 },
  { label: '2000 and later', matches: (year) => year >= 2000 },
]

// Each group returns the options a translation belongs to. Options are built
// from the data, so new translations (and new meters) show up automatically.
export const GROUPS = [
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

export const SORTS = {
  default: { label: 'Default order' },
  newest: { label: 'Newest first', compare: (a, b) => b.year - a.year },
  oldest: { label: 'Oldest first', compare: (a, b) => a.year - b.year },
  name: { label: 'Translator name', compare: (a, b) => lastName(a).localeCompare(lastName(b)) },
}

export const NO_FILTERS = Object.fromEntries(GROUPS.map((group) => [group.key, []]))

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

export function matchesFilters(t, filters) {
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

export function getOptions(group, translations) {
  const options = [...new Set(translations.flatMap(group.values))]
  return group.order ? group.order.filter((option) => options.includes(option)) : options
}

// The number of translations an option matches, given the other groups' filters
function countFor(group, option, translations, filters) {
  const selected = group.matchAll ? [...filters[group.key], option] : [option]
  return translations.filter((t) => matchesFilters(t, { ...filters, [group.key]: selected })).length
}

// Year and form or meter, e.g. "1990 · Verse"
export function describe(t, { meter = false } = {}) {
  return [t.year, (meter && t.meter) || GROUPS[0].values(t).join(' and ')].filter(Boolean).join(' · ')
}

export function countFilters(filters) {
  return GROUPS.reduce((total, group) => total + filters[group.key].length, 0)
}

// The gray panel that holds the controls, so it's clear where they end and the
// translations begin. Sorting sits under its own line, apart from the filters.
export function ControlPanel({ children, sort, onSortChange }) {
  return (
    <div className='bg-gray-100 border-2 border-gray-300 rounded-md p-4 text-base'>
      {children}
      <label className='flex items-center border-t-2 border-gray-300 mt-4 pt-4'>
        <span className='mr-3 sm:mr-0 sm:w-24 sm:shrink-0'>Sort by</span>
        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value)}
          className='border-2 border-gray-300 bg-white hover:bg-gray-200 rounded-md px-2 py-1'
        >
          {Object.entries(SORTS).map(([key, { label }]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
      </label>
    </div>
  )
}

// How many translations the controls leave, shown right under them
export function ResultCount({ visible, total, filters, onClear }) {
  return (
    <div className='flex flex-wrap gap-x-4 my-5 text-base text-gray-600'>
      <span aria-live='polite'>
        {visible === total ? `All ${total} translations` : `${visible} of ${total} translations`}
      </span>
      {countFilters(filters) > 0 && (
        <button type='button' onClick={onClear} className='underline hover:text-red-900'>
          Clear filters
        </button>
      )}
    </div>
  )
}

export function FilterButtons({ translations, filters, onChange }) {
  return (
    <div>
      {GROUPS.map((group) => (
        <div key={group.key} role='group' aria-label={group.label} className='mb-3 last:mb-0 sm:flex sm:items-baseline'>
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
                  onClick={() => onChange(toggle(group, filters, option))}
                  className={`text-base border-2 rounded-md px-3 py-1 disabled:opacity-40 ${isSelected ? 'border-red-900 bg-red-900 text-white' : 'border-gray-300 bg-white enabled:hover:bg-gray-200'}`}
                >
                  {option} ({count})
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

// The same filters behind a button, for places with less room
export function CollapsibleFilters({ children, ...props }) {
  const [isOpen, setIsOpen] = useState(false)
  const count = countFilters(props.filters)

  return (
    <div className='text-base'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <button
          type='button'
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className={`border-2 rounded-md px-3 py-1 bg-white hover:bg-gray-200 ${count ? 'border-red-900' : 'border-gray-300'}`}
        >
          Filters{count > 0 && ` (${count})`} <span aria-hidden='true'>{isOpen ? '▴' : '▾'}</span>
        </button>
        {children}
      </div>
      {isOpen && (
        <div className='mt-3'>
          <FilterButtons {...props} />
        </div>
      )}
    </div>
  )
}
