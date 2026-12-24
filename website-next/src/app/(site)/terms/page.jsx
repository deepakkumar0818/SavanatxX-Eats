import PolicyPage from '../../../views/Pages/PolicyPage';
import { TERMS } from '../../../content/policies';

export const metadata = {
  title: TERMS.title,
  description: 'The terms for ordering, booking and paying online.',
  alternates: { canonical: '/terms' },
};

export default function Page() {
  return <PolicyPage {...TERMS} />;
}
