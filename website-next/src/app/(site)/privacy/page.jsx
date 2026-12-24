import PolicyPage from '../../../views/Pages/PolicyPage';
import { PRIVACY } from '../../../content/policies';

export const metadata = {
  title: PRIVACY.title,
  description: 'How we use and protect your information.',
  alternates: { canonical: '/privacy' },
};

export default function Page() {
  return <PolicyPage {...PRIVACY} />;
}
