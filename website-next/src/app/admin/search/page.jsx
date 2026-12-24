import Search from '../../../admin/views/Search/Search'

export default async function Page({ searchParams }) {
  const { q } = await searchParams
  return <Search key={String(q)} text={String(q ?? '').trim()} />
}
