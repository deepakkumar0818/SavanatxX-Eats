'use client';

import { useEffect, useRef, useState } from 'react';
import Icon from '../Icon/Icon';

/** Photos that open in a large view. Arrow keys, Escape and a click outside work too. */
const PhotoGrid = ({ photos, featured = false }) => {
  const [shown, setShown] = useState(null);
  const dialog = useRef(null);
  const isOpen = shown !== null;

  useEffect(() => {
    if (isOpen) dialog.current.showModal();
  }, [isOpen]);

  const step = (change) => setShown((index) => (index + change + photos.length) % photos.length);
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  };

  return (
    <>
      <div className={`h-photos ${featured ? 'featured' : ''}`}>
        {photos.map(({ src, alt, group }, index) => (
          <button key={src} type='button' onClick={() => setShown(index)} aria-label={`Open photo: ${alt}`}>
            <img src={src} alt='' width='1100' height='820' loading='lazy' />
            <span>{group}</span>
          </button>
        ))}
      </div>
      {isOpen && (
        <dialog ref={dialog} className='h-lightbox' aria-label='Photo' onClose={() => setShown(null)} onKeyDown={onKeyDown}
          onClick={(e) => e.target === dialog.current && dialog.current.close()}>
          <figure>
            <img src={photos[shown].src} alt={photos[shown].alt} width='1100' height='820' />
            <figcaption>{photos[shown].alt}<span>{shown + 1} / {photos.length}</span></figcaption>
          </figure>
          <button type='button' className='close' aria-label='Close' onClick={() => dialog.current.close()}><Icon name='close' /></button>
          <button type='button' className='prev' aria-label='Previous photo' onClick={() => step(-1)}><Icon name='back' /></button>
          <button type='button' className='next' aria-label='Next photo' onClick={() => step(1)}><Icon name='arrow' /></button>
        </dialog>
      )}
    </>
  );
};

export default PhotoGrid;
