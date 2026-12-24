import Bookings from '../../../admin/views/Bookings/Bookings'
import { API_URL } from '../../../admin/config'

export default async function Page({ searchParams }) {
  const { find } = await searchParams
  return <Bookings key={String(find)} url={API_URL} find={find && String(find)} />
}
