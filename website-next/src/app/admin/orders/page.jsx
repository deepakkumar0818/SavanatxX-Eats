import Orders from '../../../admin/views/Orders/Orders'
import { API_URL } from '../../../admin/config'

export default async function Page({ searchParams }) {
  const { find } = await searchParams
  return <Orders key={String(find)} url={API_URL} find={find && String(find)} />
}
