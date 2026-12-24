import { assets } from '../../assets/assets';
import { restaurant } from '../../config/restaurant';

const STORES = [
  { link: restaurant.app.googlePlay, image: assets.play_store, label: 'Google Play' },
  { link: restaurant.app.appStore, image: assets.app_store, label: 'App Store' },
];

const DISHES = [['main-course', 'Paneer Curry Bowl'], ['pizza', 'Margherita Pizza'], ['burgers', 'The Coterie Burger']];

const AppPromo = () => (
  <section className='section' aria-labelledby='app-title' id='app-download'>
    <div className='h-app'>
      <div>
        <h2 id='app-title'>For Better Experience Download The Coterie House App</h2>
        <p>
          {STORES.some(({ link }) => link)
            ? 'Order in fewer taps, follow your delivery and keep your points in your pocket.'
            : 'Our app is on its way. Until then, everything works right here in your browser, on any phone.'}
        </p>
        <div className='h-stores'>
          {STORES.map(({ link, image, label }) => (link
            ? <a key={label} href={link} target='_blank' rel='noreferrer'><img src={image} alt={`Get it on ${label}`} loading='lazy' /></a>
            : <span key={label}><img src={image} alt={label} loading='lazy' /><small>Coming soon</small></span>
          ))}
        </div>
      </div>
      <div className='h-phone' aria-hidden='true'>
        <img src='/logo.png' alt='' loading='lazy' />
        <p>What would you like today?</p>
        {DISHES.map(([file, name]) => (
          <div key={file}><img src={`/images/site/categories/${file}.webp`} alt='' loading='lazy' /><span>{name}</span></div>
        ))}
        <b>View cart</b>
      </div>
    </div>
  </section>
);

export default AppPromo;
