import Tables from '../../../admin/views/Tables/Tables'
import { API_URL } from '../../../admin/config'

export default async function Page({ searchParams }) {
  const { find } = await searchParams
  return <Tables key={String(find)} url={API_URL} find={find && String(find)} />
}
