import { restaurant } from '../../config/restaurant';
import Icon from '../Icon/Icon';

const StatsCard = () => (
  <dl className='h-stats' aria-label='The Coterie House in numbers'>
    {restaurant.stats.map(({ icon, value, label }) => (
      <div key={label}>
        <Icon name={icon} size={26} />
        <dd>{value}</dd>
        <dt>{label}</dt>
      </div>
    ))}
  </dl>
);

export default StatsCard;
