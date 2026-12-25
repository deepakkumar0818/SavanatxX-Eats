import Orders from '../../../admin/erp/Orders'

export default async function Page({ searchParams }) {
  const { find } = await searchParams
  return <Orders key={String(find)} find={find && String(find)} />
}
