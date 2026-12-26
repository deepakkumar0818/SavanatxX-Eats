import { useEffect } from 'react'
import { AppState, View } from 'react-native'
import { Stack } from 'expo-router'
import { useOutboxSync } from '@/features/outbox'
import { useCart, useOutbox } from '@/lib/cart'
import { useSession } from '@/lib/session'
import { C } from '@/ui/theme'

/** Everything behind the staff login. */
export default function StaffLayout() {
  const { state, me } = useSession()
  useOutboxSync(state === 'in')
  // A changed role or a new branch is there as soon as the app is opened again
  useEffect(() => {
    if (state !== 'in') return undefined
    const back = AppState.addEventListener('change', (now) => { if (now === 'active') useSession.getState().refresh() })
    return () => back.remove()
  }, [state])
  // A phone that several people use: the order of one is not shown to the next.
  // And an order that was already on its way when the app was closed is not in the cart any more.
  useEffect(() => {
    if (!me) return
    const { owner, lines, requestId, clear } = useCart.getState()
    if (lines.length && (owner !== me.id || useOutbox.getState().orders.some((o) => o.id === requestId))) clear()
  }, [me])
  if (state === 'loading') return <View className='flex-1 bg-cream' />
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.cream }, animation: 'slide_from_right' }}>
      <Stack.Protected guard={state === 'in'}>
        <Stack.Screen name='(tabs)' />
        <Stack.Screen name='order/[id]' />
        <Stack.Screen name='checkout' options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name='qr' />
        <Stack.Screen name='scan' options={{ animation: 'fade' }} />
        <Stack.Screen name='alerts' />
        <Stack.Screen name='profile' />
      </Stack.Protected>
      <Stack.Protected guard={state === 'out'}>
        <Stack.Screen name='login' options={{ animation: 'fade' }} />
        <Stack.Screen name='forgot' />
      </Stack.Protected>
    </Stack>
  )
}
