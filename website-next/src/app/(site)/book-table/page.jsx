import BookTable from '../../../views/BookTable/BookTable';
import { TIME_SLOTS } from '../../../utils/timeSlots';

export const metadata = {
  title: 'Book a table',
  description: 'Reserve your table and pre-order your dishes.',
  alternates: { canonical: '/book-table' },
};

export default async function Page({ searchParams }) {
  const { date, time, guests } = await searchParams;
  return (
    <BookTable
      date={/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''}
      time={TIME_SLOTS.includes(time) ? time : ''}
      guests={/^([1-9]|10)$/.test(guests) ? guests : '2'}
    />
  );
}
