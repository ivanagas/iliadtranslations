'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { CollapsibleFilters, GROUPS, NO_FILTERS, describe, matchesFilters } from './translation-filters'

// Lowercase and without accents, so "Bronte" would find "Brontë"
function normalize(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

// Every word must match, so "prose 18" finds 19th century prose
function matchesSearch(t, search) {
  const text = normalize([t.translator, t.year, t.meter, ...GROUPS[0].values(t)].filter(Boolean).join(' '))
  return normalize(search).split(/\s+/).every((word) => text.includes(word))
}

// A button that opens a searchable list of translations.
// `taken` are slugs already on screen, which can't be picked again.
export default function TranslationPicker({ translations, value, taken, onPick, label, children, buttonClassName, panelClassName }) {
  const [isOpen, setIsOpen] = useState(false)
  const wrapperRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    const closeOutside = (e) => {
      if (!wrapperRef.current.contains(e.target)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [isOpen])

  const close = () => {
    setIsOpen(false)
    buttonRef.current.focus()
  }

  return (
    <div
      ref={wrapperRef}
      className='relative min-w-0'
      onKeyDown={(e) => {
        if (e.key === 'Escape' && isOpen) close()
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !wrapperRef.current.contains(e.relatedTarget)) setIsOpen(false)
      }}
    >
      <button
        ref={buttonRef}
        type='button'
        aria-haspopup='dialog'
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`border-2 rounded-md hover:bg-gray-100 ${isOpen ? 'border-red-900' : 'border-gray-300'} ${buttonClassName}`}
      >
        {children}
      </button>
      {isOpen && (
        <PickerPanel
          translations={translations}
          value={value}
          taken={taken}
          label={label}
          className={panelClassName}
          onClose={close}
          onPick={(slug) => {
            close()
            onPick(slug)
          }}
        />
      )}
    </div>
  )
}

function PickerPanel({ translations, value, taken, label, className, onClose, onPick }) {
  const id = useId()
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState(NO_FILTERS)
  const [activeSlug, setActiveSlug] = useState(value)
  const panelRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const visible = translations.filter((t) => matchesFilters(t, filters) && matchesSearch(t, search))
  const enabled = visible.filter((t) => !taken.includes(t.slug))
  const active = enabled.find((t) => t.slug === activeSlug) ?? enabled[0]

  useEffect(() => {
    // On touch screens, focusing the search box would cover the list with a keyboard
    const target = window.matchMedia('(pointer: coarse)').matches ? panelRef.current : inputRef.current
    target.focus({ preventScroll: true })
    panelRef.current.scrollIntoView({ block: 'nearest' })
  }, [])

  // Keep the active option visible without scrolling the page
  useEffect(() => {
    const list = listRef.current
    const option = list.querySelector('[data-active]')
    if (!option) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [active?.slug])

  const handleKeyDown = (e) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const index = enabled.indexOf(active) + (e.key === 'ArrowDown' ? 1 : -1)
      if (enabled[index]) setActiveSlug(enabled[index].slug)
    } else if (e.key === 'Enter' && active) {
      e.preventDefault()
      onPick(active.slug)
    }
  }

  return (
    <div
      ref={panelRef}
      role='dialog'
      aria-label={label}
      tabIndex={-1}
      className={`fixed inset-0 z-50 flex flex-col bg-white p-4 outline-none ${className}`}
    >
      <div className='flex items-center gap-3 mb-3'>
        <input
          ref={inputRef}
          type='text'
          role='combobox'
          aria-label='Search translations'
          aria-expanded='true'
          aria-controls={`${id}-list`}
          aria-activedescendant={active && `${id}-${active.slug}`}
          autoComplete='off'
          placeholder='Search by name, year or style'
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setActiveSlug(null)
          }}
          onKeyDown={handleKeyDown}
          className='min-w-0 grow text-base border-2 border-gray-300 rounded-md px-3 py-2 outline-none focus:border-red-900'
        />
        <button type='button' onClick={onClose} className='text-base underline hover:text-red-900'>Close</button>
      </div>
      <div className='max-h-[45%] shrink-0 overflow-y-auto'>
        <CollapsibleFilters translations={translations} filters={filters} onChange={setFilters}>
          <span aria-live='polite'>{visible.length} of {translations.length}</span>
        </CollapsibleFilters>
      </div>
      <ul ref={listRef} id={`${id}-list`} role='listbox' aria-label='Translations' className='relative mt-3 min-h-0 grow overflow-y-auto overscroll-contain'>
        {visible.map((t) => {
          const isTaken = taken.includes(t.slug)
          const isActive = t === active
          return (
            <li
              key={t.slug}
              id={`${id}-${t.slug}`}
              role='option'
              aria-selected={t.slug === value}
              aria-disabled={isTaken}
              data-active={isActive || undefined}
              onPointerMove={() => {
                if (!isTaken) setActiveSlug(t.slug)
              }}
              onClick={() => {
                if (!isTaken) onPick(t.slug)
              }}
              className={`rounded-md px-3 py-2 ${isTaken ? 'opacity-50' : 'cursor-pointer'} ${isActive ? 'bg-gray-100' : ''}`}
            >
              <div className={`text-base ${t.slug === value ? 'text-red-900' : ''}`}>{t.translator}</div>
              <div className='text-sm text-gray-600'>
                {describe(t)}{t.slug === value ? ' · Showing here' : isTaken && ' · Already showing'}
              </div>
            </li>
          )
        })}
      </ul>
      {visible.length === 0 && <p className='text-base'>No translations match.</p>}
    </div>
  )
}
