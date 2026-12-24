import Link from 'next/link';
import PageTop from '../../../views/Pages/PageTop';
import Icon from '../../../components/Icon/Icon';
import JsonLd from '../../../components/JsonLd';
import { FAQ } from '../../../content/faq';

export const metadata = {
  title: 'Frequently asked questions',
  description: 'Answers about delivery, payment, coupons, points, table bookings and parties.',
  alternates: { canonical: '/faq' },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
};

export default function Page() {
  return (
    <>
      <JsonLd data={structuredData} />
      <PageTop title='Frequently Asked Questions' text='Delivery, payment, bookings and everything in between.' />
      <div className='section'>
        <div className='faq-list'>
          {FAQ.map(({ q, a }, index) => (
            <details key={q} open={index === 0}>
              <summary>{q}<Icon name='down' size={22} /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
        <div className='page-end'>
          <p>Still have a question?</p>
          <Link href='/contact' className='ui-btn'>Contact Us</Link>
        </div>
      </div>
    </>
  );
}
