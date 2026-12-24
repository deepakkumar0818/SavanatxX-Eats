import Contact from '../../../views/Contact/Contact';

export const metadata = {
  title: 'Contact us',
  description: 'Call, email or send us a message.',
  alternates: { canonical: '/contact' },
};

export default function Page() {
  return <Contact />;
}
