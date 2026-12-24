'use client'

import Tables from '../../../admin/views/Tables/Tables'
import { API_URL } from '../../../admin/config'

export default function Page() {
  return <Tables url={API_URL} />
}
