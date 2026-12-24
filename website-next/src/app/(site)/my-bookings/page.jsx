import MyBookings from '../../../views/MyBookings/MyBookings';

export const metadata = {
  title: 'My bookings',
  robots: { index: false },
};

export default function Page() {
  return <MyBookings />;
}
