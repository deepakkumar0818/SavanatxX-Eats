'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import './DishDialog.css';
import { optimizedImage } from '../../utils/image';

export const SPICE = { none: 'Not spicy', mild: '🌶 Mild', medium: '🌶🌶 Medium', hot: '🌶🌶🌶 Hot' };

/** Full details of one dish. `children` holds the add-to-cart controls. */
const DishDialog = ({ dish, onClose, children }) => {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className='dish-dialog'
      aria-label={dish.name}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <button type='button' className='dish-close' aria-label='Close' onClick={() => ref.current.close()}>✕</button>
      <img src={optimizedImage(dish.image, 900)} alt={dish.name} />
      <div className='dish-body'>
        <h2>{dish.name}</h2>
        <p className='dish-price'>₹{dish.price}</p>
        <p>{dish.description}</p>
        <dl>
          {SPICE[dish.spice] && <div><dt>Spice</dt><dd>{SPICE[dish.spice]}</dd></div>}
          {dish.prepMins > 0 && <div><dt>Cooking time</dt><dd>About {dish.prepMins} min</dd></div>}
          <div>
            <dt>Allergens</dt>
            <dd>{dish.allergens?.length ? `Contains ${dish.allergens.join(', ')}` : 'Not listed. Please ask us before ordering.'}</dd>
          </div>
        </dl>
        <div className='dish-actions'>
          {children}
          <Link href={`/menu/${dish._id}`} className='text-link'>Full details</Link>
        </div>
      </div>
    </dialog>,
    document.body
  );
};

export default DishDialog;
