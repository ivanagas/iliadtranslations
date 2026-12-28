'use client'
import React, { useState } from 'react';

export default function Selector(props) {

  const translator = props.data

  const [selectedPassage, setSelectedPassage] = useState('Book 1 - Intro');

  const passages = Object.keys(translator.quotes);

  const handlePassageSelection = (passage) => {
    setSelectedPassage(passage);
  };

  const formatPassage = (passage) => {
    return passage?.split("\n").map((text, i) => {
      // Some verse has a wide gap mid-line. Only show it where the line fits.
      const [start, end] = text.split('\u2003\u2003')
      return (
        <React.Fragment key={i}>
          {i > 0 && <br/>}
          {start}
          {end && <> <span className='hidden md:inline'>{'\u2003'}</span>{end}</>}
        </React.Fragment>
      )
    })
  }

  return (
    <div>
      <div className='mx-auto flex flex-wrap gap-2'>
        {passages.map((passage, index) => (
          <button
            key={index}
            onClick={() => handlePassageSelection(passage)}
            className={selectedPassage === passage ? 'text-base border-2 rounded-md border-red-900 px-3 py-2' : 'text-base border-2 border-gray-300 hover:bg-gray-100 rounded-md px-3 py-2'}
          >
            {passage}
          </button>
        ))}
      </div>
      <PageLinks source={props.sources?.[selectedPassage]} />
      <p className='my-2 leading-relaxed'>{formatPassage(translator.quotes[selectedPassage])}</p>
      {/* Explains the gap, so it goes wherever the gap does */}
      {translator.passageNote && <p className='hidden md:block mb-3 text-sm text-gray-600'>{translator.passageNote}</p>}
    </div>
  )
}

// Links to where the passage is printed, from page_sources.json
function PageLinks({ source }) {
  if (!source) return null

  const link = (page, text) => (
    <a href={page.url} className='underline hover:text-red-900'>{text}</a>
  )

  // Web editions have no page numbers
  if (!source.pages[0].page) {
    return <p className='mt-3 text-sm text-gray-600'>{link(source.pages[0], 'See this passage online')}</p>
  }

  return (
    <p className='mt-3 text-sm text-gray-600'>
      {source.quotedIn
        ? `Quoted in ${source.quotedIn}, `
        : `See it in the ${source.edition ? `${source.edition} edition` : 'book'}: `}
      {source.volume && `volume ${source.volume}, `}
      {source.pages.map((page, i) => (
        <React.Fragment key={page.url}>
          {i > 0 && ' and '}
          {link(page, `page ${page.page}`)}
        </React.Fragment>
      ))}
    </p>
  )
}
