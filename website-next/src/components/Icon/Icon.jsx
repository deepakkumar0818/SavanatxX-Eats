import { PATHS } from './paths';

/** A small line icon. It is decoration: put the meaning in text or an aria-label next to it. */
const Icon = ({ name, size = 20, filled = false, className }) => (
  <svg className={className} width={size} height={size} viewBox='0 0 24 24' fill={filled ? 'currentColor' : 'none'}
    stroke='currentColor' strokeWidth='1.7' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
    <path d={PATHS[name]} />
  </svg>
);

export default Icon;
