'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FilterButtons, GROUPS, NO_FILTERS, SORTS, countFilters, describe, getOptions, matchesFilters } from './translation-filters'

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

  const hasFilters = countFilters(filters) > 0
  const visible = translations.filter((t) => matchesFilters(t, filters))
  if (SORTS[sort].compare) visible.sort(SORTS[sort].compare)

  return (
    <div>
      <FilterButtons translations={translations} filters={filters} onChange={(newFilters) => update(newFilters, sort)} />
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
              {describe(t, { meter: true })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
