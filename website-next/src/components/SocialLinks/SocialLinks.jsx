import Icon from '../Icon/Icon';
import { restaurant } from '../../config/restaurant';

const LINKS = { ...restaurant.social, whatsapp: restaurant.whatsapp && `https://wa.me/${restaurant.whatsapp}` };
const NAMES = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn', whatsapp: 'WhatsApp' };

export const hasSocial = Object.keys(NAMES).some((key) => LINKS[key]);

/** Icons for the social pages that are filled in in config/restaurant.js. */
const SocialLinks = ({ size = 18 }) =>
  Object.entries(NAMES).map(([key, label]) => LINKS[key] && (
    <a key={key} href={LINKS[key]} target='_blank' rel='noreferrer' aria-label={label}>
      <Icon name={key} size={size} />
    </a>
  ));

export default SocialLinks;
