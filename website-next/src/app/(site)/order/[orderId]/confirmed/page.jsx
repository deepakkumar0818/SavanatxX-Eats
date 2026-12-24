import { OrderConfirmed } from '../../../../../views/Order/OrderPages';

export const metadata = { title: 'Order confirmed', robots: { index: false } };

export default async function Page({ params }) {
  const { orderId } = await params;
  return <OrderConfirmed orderId={orderId} />;
}
