import { FlatList } from 'react-native'
import { router, type Href } from 'expo-router'
import { mayOpen } from '@/lib/modules'
import type { Row } from '@/lib/api'
import { useLoad } from '@/lib/queries'
import { useSession } from '@/lib/session'
import { Empty, Loaded, Screen } from '@/ui/base'
import { LineCard, usePull } from '@/ui/list'

/** "/admin/stock?tab=alerts" on the website is "/staff/stock?tab=alerts" here */
const here = (link: string) => link.replace('/admin/', '/')
export default function Alerts() {
  const me = useSession((s) => s.me)
  const loaded = useLoad('/alerts', 60000)
  const pull = usePull(loaded.refresh)
  return (
    <Screen back title='What needs attention'>
      <FlatList data={(loaded.data?.alerts ?? []) as Row[]} keyExtractor={(a) => a.text} refreshControl={pull} contentContainerStyle={{ padding: 16, gap: 10 }} ListEmptyComponent={loaded.data ? <Empty icon='checkmark-circle-outline'>Everything is done.</Empty> : <Loaded from={loaded}>{() => null}</Loaded>}
        renderItem={({ item: a }) => { const link = here(a.link); return <LineCard line={{ title: a.text }} onPress={mayOpen(me, link.slice(1).split('?')[0]) ? () => router.navigate(`/staff${link}` as Href) : undefined} /> }} />
    </Screen>
  )
}
