import { Redirect, type Href } from 'expo-router'
import { tabsFor } from '@/lib/modules'
import { useSession } from '@/lib/session'

/** Everyone starts where they work. */
export default function Start() {
  const me = useSession((s) => s.me)
  return <Redirect href={`/staff/${tabsFor(me)[0]?.key ?? 'more'}` as Href} />
}
