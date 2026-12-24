import MyOrders from '../../../views/MyOrders/MyOrders';

export const metadata = {
  title: 'My orders',
  robots: { index: false },
};

export default function Page() {
  return <MyOrders />;
}
