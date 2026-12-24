import SectionTop from '../../components/home/SectionTop';

const PageTop = ({ title, text, children }) => (
  <div className='page-top bleed on-dark'>
    <div className='wrap'><SectionTop as='h1' title={title} text={text} centered>{children}</SectionTop></div>
  </div>
);

export default PageTop;
