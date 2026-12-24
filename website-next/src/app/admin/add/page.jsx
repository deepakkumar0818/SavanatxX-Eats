'use client'

import Add from '../../../admin/views/Add/Add'
import { API_URL } from '../../../admin/config'

export default function Page() {
  return <Add url={API_URL} />
}
