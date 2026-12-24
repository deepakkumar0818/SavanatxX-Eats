'use client'

import Bookings from '../../../admin/views/Bookings/Bookings'
import { API_URL } from '../../../admin/config'

export default function Page() {
  return <Bookings url={API_URL} />
}
