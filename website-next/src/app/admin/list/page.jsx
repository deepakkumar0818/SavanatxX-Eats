import List from '../../../admin/views/List/List'
import { API_URL } from '../../../admin/config'

export default async function Page({ searchParams }) {
  const { search } = await searchParams
  return <List key={String(search)} url={API_URL} search={search && String(search)} />
}
