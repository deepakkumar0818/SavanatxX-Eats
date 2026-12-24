import { TrackOrder } from '../../../../views/Order/OrderPages';

export const metadata = { title: 'Track your order', robots: { index: false } };

export default async function Page({ params }) {
  const { orderId } = await params;
  return <TrackOrder orderId={orderId} />;
}
