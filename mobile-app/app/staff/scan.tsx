import { router } from 'expo-router'
import { Scanner } from '@/features/scanner'
import { get } from '@/lib/api'
import { Screen } from '@/ui/base'

export default function Scan() {
  return <Screen back title='Scan a table'><Scanner onToken={async (token) => { const { table } = await get(`/floor/scan?token=${encodeURIComponent(token)}`); router.dismissTo({ pathname: '/staff/floor', params: { open: table.id } }) }} /></Screen>
}
