import { useState } from 'react'
import { router } from 'expo-router'
import { Linking, ScrollView, Text, View } from 'react-native'
import Constants from 'expo-constants'
import { API_URL, post } from '@/lib/api'
import { useCart, useOutbox, isMine } from '@/lib/cart'
import { time } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { registerPush, usePushState } from '@/lib/push'
import { useAct } from '@/lib/queries'
import { useSession } from '@/lib/session'
import { Button, Card, Facts, Screen, Small, Title } from '@/ui/base'
import { Check, FormSheet } from '@/ui/form'
import { ask } from '@/ui/sheet'
import { toast } from '@/ui/toast'

export default function Profile() {
  const { me, branches, working, refresh, signOut, signIn } = useSession()
  const push = usePushState()
  const sound = usePrefs((s) => s.sound)
  const { busy, act } = useAct()
  const [changing, setChanging] = useState(false)
  const [asking, setAsking] = useState(false)
  const atWork = Boolean(working?.checkIn && !working?.checkOut)
  const leave = async () => {
    const waiting = useOutbox.getState().orders.filter(isMine).length
    const open = useCart.getState().lines.length
    const text = waiting ? `${waiting} order${waiting > 1 ? 's are' : ' is'} not confirmed by the server yet and only sent when you sign in again on this phone.` : open ? 'The order you are taking is removed.' : undefined
    if (await ask({ title: 'Sign out?', text, yes: 'Sign out', danger: Boolean(text) })) { useCart.getState().clear(); await signOut() }
  }
  return (
    <Screen back title='Your profile'>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
        <Card><Text className='text-[21px] font-extrabold text-ink'>{me?.name}</Text><Small>{me?.role} · {branches.find((b) => b.id === me?.branchId)?.name}</Small></Card>
        {me?.id ? <><Title>Work time</Title><Card>
          <Facts rows={[['Checked in', working?.checkIn && time(working.checkIn)], ['Checked out', working?.checkOut && time(working.checkOut)]]} />
          <Button label={atWork ? 'Check out' : 'Check in'} kind={atWork ? 'plain' : 'primary'} busy={busy} disabled={Boolean(working?.checkOut)} onPress={() => { act(async () => { await post('/me/clock', { action: atWork ? 'out' : 'in' }); await refresh() }, atWork ? 'Checked out' : 'Checked in') }} />
        </Card></> : null}
        <Title>This phone</Title>
        <Card>
          <Check label='Ring for new orders and requests' hint='While the kitchen, request or delivery screen is open' value={sound} onChange={(v) => usePrefs.setState({ sound: v })} />
          <View className='mt-1 border-t border-line pt-3'><Text className='text-[15px] font-semibold text-ink'>Notifications</Text><Small>{push.text}</Small>{!push.on && push.canAsk && <View className='mt-2 flex-row'><Button small kind='plain' label='Switch on' busy={asking} onPress={async () => { setAsking(true); try { await registerPush(true) } finally { setAsking(false) } if (usePushState.getState().text.startsWith('Switched off')) Linking.openSettings() }} /></View>}</View>
        </Card>
        <Title>Customers</Title>
        <Button kind='plain' icon='storefront-outline' label='Open the customer side' onPress={() => router.replace('/')} />
        <Title>Login</Title>
        <View className='gap-3'>{me?.id ? <Button kind='plain' icon='key-outline' label='Change my password' onPress={() => setChanging(true)} /> : <Small>You use the shared password. It is changed in the settings of the website.</Small>}<Button kind='danger' icon='log-out-outline' label='Sign out' onPress={leave} /></View>
        <Small className='mt-6 text-center'>Version {Constants.expoConfig?.version} · {API_URL.replace(/^https?:\/\//, '')}</Small>
      </ScrollView>
      {changing && <FormSheet title='Change my password' onClose={() => setChanging(false)} fields={[{ name: 'username', label: 'User name', required: true, hint: 'To sign you in again on this phone' }, { name: 'current', label: 'Current password', type: 'password', required: true }, { name: 'next', label: 'New password', type: 'password', required: true, hint: 'At least 8 characters. Other phones are signed out.' }]}
        onSave={async (v) => { await post('/me/password', { current: v.current, next: v.next }); try { await signIn(v.username, v.next); toast('Your password is changed') } catch { await signOut('Your password is changed. Please sign in with the new one.') } }} />}
    </Screen>
  )
}
