'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { CollapsibleFilters, NO_FILTERS, describe, matchesFilters } from './translation-filters'

const PANEL_WIDTH = 416
const PANEL_GAP = 4

// A button that opens a list of translations, which can be narrowed with filters.
// `taken` are slugs already on screen, which can't be picked again.
//
// On larger screens the panel is placed inside the closest positioned ancestor.
// Nothing between that and the picker may be positioned: that way a sideways
// scrolling row of pickers doesn't cut the panel off.
export default function TranslationPicker({ translations, value, taken, onPick, label, children, className }) {
  const [position, setPosition] = useState(null)
  const wrapperRef = useRef(null)
  const buttonRef = useRef(null)
  const isOpen = position !== null

  useEffect(() => {
    if (!isOpen) return
    const close = () => setPosition(null)
    const closeOutside = (e) => {
      if (!wrapperRef.current.contains(e.target)) close()
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('resize', close)
    }
  }, [isOpen])

  const open = () => {
    const button = buttonRef.current.getBoundingClientRect()
    const parent = buttonRef.current.offsetParent.getBoundingClientRect()
    const left = Math.min(button.left - parent.left, parent.width - PANEL_WIDTH)
    setPosition({
      '--panel-left': `${Math.max(left, 0)}px`,
      '--panel-top': `${button.bottom - parent.top + PANEL_GAP}px`,
    })
  }

  const close = () => {
    setPosition(null)
    buttonRef.current.focus()
  }

  return (
    <div
      ref={wrapperRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && isOpen) close()
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !wrapperRef.current.contains(e.relatedTarget)) setPosition(null)
      }}
    >
      <button
        ref={buttonRef}
        type='button'
        aria-haspopup='dialog'
        aria-expanded={isOpen}
        onClick={isOpen ? close : open}
        className={`border-2 rounded-md hover:bg-gray-100 ${isOpen ? 'border-red-900' : 'border-gray-300'} ${className}`}
      >
        {children}
      </button>
      {isOpen && (
        <PickerPanel
          translations={translations}
          value={value}
          taken={taken}
          label={label}
          style={position}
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

function PickerPanel({ translations, value, taken, label, style, onClose, onPick }) {
  const id = useId()
  const [filters, setFilters] = useState(NO_FILTERS)
  const [activeSlug, setActiveSlug] = useState(value)
  const panelRef = useRef(null)
  const listRef = useRef(null)

  const visible = translations.filter((t) => matchesFilters(t, filters))
  const enabled = visible.filter((t) => !taken.includes(t.slug))
  const active = enabled.find((t) => t.slug === activeSlug) ?? enabled[0]

  useEffect(() => {
    listRef.current.focus({ preventScroll: true })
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
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const index = enabled.indexOf(active) + (e.key === 'ArrowDown' ? 1 : -1)
      if (enabled[index]) setActiveSlug(enabled[index].slug)
    } else if ((e.key === 'Enter' || e.key === ' ') && active) {
      e.preventDefault()
      onPick(active.slug)
    }
  }

  return (
    <div
      ref={panelRef}
      role='dialog'
      aria-label={label}
      style={style}
      className='fixed inset-0 z-50 flex flex-col bg-white text-base md:absolute md:inset-auto md:left-(--panel-left) md:top-(--panel-top) md:h-[30rem] md:w-[26rem] md:border-2 md:border-gray-300 md:rounded-md md:shadow-lg md:overflow-hidden'
    >
      <div className='flex max-h-[55%] shrink-0 items-start gap-4 overflow-y-auto bg-gray-100 border-b-2 border-gray-300 p-4'>
        <div className='min-w-0 grow'>
          <CollapsibleFilters translations={translations} filters={filters} onChange={setFilters}>
            <span aria-live='polite' className='text-gray-600'>{visible.length} of {translations.length}</span>
          </CollapsibleFilters>
        </div>
        <button type='button' onClick={onClose} className='py-1 underline hover:text-red-900'>Close</button>
      </div>
      <ul
        ref={listRef}
        role='listbox'
        aria-label='Translations'
        aria-activedescendant={active && `${id}-${active.slug}`}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className='relative min-h-0 grow overflow-y-auto overscroll-contain p-2 outline-none'
      >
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
              <div className={t.slug === value ? 'text-red-900' : ''}>{t.translator}</div>
              <div className='text-sm text-gray-600'>
                {describe(t)}{t.slug === value ? ' · Showing here' : isTaken && ' · Already showing'}
              </div>
            </li>
          )
        })}
        {visible.length === 0 && <li className='px-3 py-2'>No translations match these filters.</li>}
      </ul>
    </div>
  )
}
