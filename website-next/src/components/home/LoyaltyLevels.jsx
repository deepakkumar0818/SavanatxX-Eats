import Icon from '../Icon/Icon';

/** Membership levels, straight from server/config/offers.js. */
const LoyaltyLevels = ({ loyalty, current }) => (
  <ol className='h-levels'>
    {loyalty.levels.map(({ name, from, percent }, index) => (
      <li key={name} className={current === name ? 'current' : undefined}>
        <Icon name='crown' size={26} filled={index > 0} />
        <h3>{name}</h3>
        <p>{from === 0 ? 'From your first order' : `From ${from.toLocaleString('en-IN')} points earned`}</p>
        <b>{percent ? `${percent}% off every order` : 'Points on every order'}</b>
        {current === name && <small>Your level</small>}
      </li>
    ))}
  </ol>
);

export default LoyaltyLevels;
