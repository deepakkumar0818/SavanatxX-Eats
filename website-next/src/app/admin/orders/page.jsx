'use client'

import Orders from '../../../admin/views/Orders/Orders'
import { API_URL } from '../../../admin/config'

export default function Page() {
  return <Orders url={API_URL} />
}
