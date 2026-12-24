import Icon from '../Icon/Icon';
import SectionTop from './SectionTop';

const REASONS = [
  { icon: 'leaf', title: 'Fresh Ingredients', text: 'Vegetables, herbs and meat chosen for the day’s cooking.' },
  { icon: 'truck', title: 'Fast Delivery', text: 'Most orders reach your door in 25 to 30 minutes.' },
  { icon: 'chef', title: 'Expert Chefs', text: 'An experienced kitchen that cooks every dish to order.' },
  { icon: 'shield', title: 'Quality Promise', text: 'Something not right? Tell us and we will put it right.' },
];

const WhyUs = () => (
  <section className='section' aria-labelledby='why-title'>
    <SectionTop id='why-title' title='Why Order From Us' centered />
    <ul className='h-why'>
      {REASONS.map(({ icon, title, text }) => (
        <li key={title}>
          <Icon name={icon} size={34} />
          <h3>{title}</h3>
          <p>{text}</p>
        </li>
      ))}
    </ul>
  </section>
);

export default WhyUs;
