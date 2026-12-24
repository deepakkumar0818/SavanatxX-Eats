import PolicyPage from '../../../views/Pages/PolicyPage';
import { REFUNDS } from '../../../content/policies';

export const metadata = {
  title: REFUNDS.title,
  description: 'What to do when an order is wrong, late or cancelled.',
  alternates: { canonical: '/refund-policy' },
};

export default function Page() {
  return <PolicyPage {...REFUNDS} />;
}
