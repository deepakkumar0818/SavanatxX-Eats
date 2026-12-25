import Reservations from '../../../admin/erp/Reservations'

export default async function Page({ searchParams }) {
  const { find } = await searchParams
  return <Reservations key={String(find)} find={find && String(find)} />
}
