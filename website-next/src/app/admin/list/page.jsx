'use client'

import List from '../../../admin/views/List/List'
import { API_URL } from '../../../admin/config'

export default function Page() {
  return <List url={API_URL} />
}
