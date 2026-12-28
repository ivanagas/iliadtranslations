'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ControlPanel, FilterButtons, GROUPS, NO_FILTERS, ResultCount, SORTS, describe, getOptions, matchesFilters } from './translation-filters'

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

  const visible = translations.filter((t) => matchesFilters(t, filters))
  if (SORTS[sort].compare) visible.sort(SORTS[sort].compare)

  return (
    <div>
      <ControlPanel sort={sort} onSortChange={(newSort) => update(filters, newSort)}>
        <FilterButtons translations={translations} filters={filters} onChange={(newFilters) => update(newFilters, sort)} />
      </ControlPanel>
      <ResultCount
        visible={visible.length}
        total={translations.length}
        filters={filters}
        onClear={() => update(NO_FILTERS, sort)}
      />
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
