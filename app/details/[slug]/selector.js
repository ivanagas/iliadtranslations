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
      <p className='my-2 leading-relaxed'>{formatPassage(translator.quotes[selectedPassage])}</p>
      {/* Explains the gap, so it goes wherever the gap does */}
      {translator.passageNote && <p className='hidden md:block mb-3 text-sm text-gray-600'>{translator.passageNote}</p>}
    </div>
  )
}
