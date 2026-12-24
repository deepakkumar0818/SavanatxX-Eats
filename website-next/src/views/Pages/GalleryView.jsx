'use client';

import { useState } from 'react';
import PhotoGrid from '../../components/home/PhotoGrid';
import { GALLERY } from '../../content/gallery';

const GROUPS = ['All', ...new Set(GALLERY.map(({ group }) => group))];

const GalleryView = () => {
  const [group, setGroup] = useState('All');
  return (
    <div className='section'>
      <div className='h-filters' role='group' aria-label='Filter photos'>
        {GROUPS.map((name) => (
          <button key={name} type='button' aria-pressed={group === name} onClick={() => setGroup(name)}>{name}</button>
        ))}
      </div>
      <PhotoGrid key={group} photos={GALLERY.filter((photo) => group === 'All' || photo.group === group)} />
    </div>
  );
};

export default GalleryView;
