import './TopBar.css';
import Icon from '../Icon/Icon';
import SocialLinks from '../SocialLinks/SocialLinks';
import { mapLink, restaurant, telLink } from '../../config/restaurant';

const TopBar = () => (
  <div className='topbar'>
    <div className='wrap'>
      {restaurant.address.length > 0 && (
        <a className='topbar-address' href={mapLink} target='_blank' rel='noreferrer'><Icon name='pin' size={15} />{restaurant.address.join(', ')}</a>
      )}
      {restaurant.phone && <a href={telLink}><Icon name='phone' size={15} />{restaurant.phone}</a>}
      {restaurant.email && <a className='topbar-mail' href={`mailto:${restaurant.email}`}><Icon name='mail' size={15} />{restaurant.email}</a>}
      <div className='topbar-social'><SocialLinks size={16} /></div>
    </div>
  </div>
);

export default TopBar;
