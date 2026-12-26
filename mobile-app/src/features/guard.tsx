import type { ReactNode } from 'react'
import { IconButton, Empty, Screen } from '@/ui/base'
import { router } from 'expo-router'
import { mayOpen, MODULES } from '@/lib/modules'
import { useLoad } from '@/lib/queries'
import { useSession } from '@/lib/session'

/** One module: its title, the bell, and the question if this person may open it. The server refuses the data as well. */
export function Module({ name, actions, children }: { name: string; actions?: ReactNode; children: ReactNode }) {
  const me = useSession((s) => s.me)
  const alerts = useLoad('/alerts', 60000)
  const module = MODULES.find((m) => m.key === name)!
  return (
    <Screen title={module.label} actions={<>{actions}<IconButton icon='notifications-outline' label='What needs attention' count={alerts.data?.alerts.length ?? 0} onPress={() => router.push('/staff/alerts')} /></>}>
      {mayOpen(me, name) ? children : <Empty icon='lock-closed-outline'>Your role does not allow this. Ask the owner or manager.</Empty>}
    </Screen>
  )
}
