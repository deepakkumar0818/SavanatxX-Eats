import { useState } from 'react'
import { KeyboardAvoidingView, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Scanner, tokenOf } from '@/features/scanner'
import { call } from '@/shop/store'
import { Btn, Entry, Icon, K, Popup, Problem, T, Tap } from '@/shop/ui'

/** The server decides if a code belongs to a table; the phone never chooses a table number. */
async function openTable(token: string) {
  await call(`/api/dine/table/${encodeURIComponent(token)}`)
  router.replace(`/t/${token}`)
}
export default function Scan() {
  const { top, bottom } = useSafeAreaInsets()
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setError(''); setBusy(true)
    try { const token = tokenOf(text); if (!token) throw new Error('This is not the link of a table.'); await openTable(token); setTyping(false) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  return (
    <KeyboardAvoidingView behavior='padding' style={{ flex: 1, backgroundColor: K.white }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: top + 6, paddingBottom: 6, paddingHorizontal: 8, backgroundColor: K.dark }}><Tap label='Back' onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/') }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name='back' size={24} color={K.white} /></Tap><T head serif s={22} c={K.white}>Scan your table</T></View>
      <View style={{ flex: 1 }}><Scanner onToken={openTable} /></View>
      <View style={{ gap: 4, padding: 16, paddingBottom: bottom + 16 }}><T s={14} c={K.soft} center>Order and pay from your phone. You do not need an account.</T><Btn small kind='outline' label='Camera does not work? Enter the link' onPress={() => setTyping(true)} style={{ alignSelf: 'center', marginTop: 8 }} /></View>
      {typing && <Popup title='Link of your table' onClose={() => setTyping(false)}><View style={{ gap: 14 }}><T s={15} c={K.soft}>Open the QR code with the camera of your phone, copy the link and put it here. Our staff can also help you.</T><Entry label='Link of the table' type='email' placeholder='https://…/t/…' value={text} onChange={setText} onSubmit={() => { go() }} />{error ? <Problem>{error}</Problem> : null}<Btn square label='Open the menu' busy={busy} disabled={!text.trim()} onPress={() => { go() }} style={{ alignSelf: 'stretch' }} /></View></Popup>}
    </KeyboardAvoidingView>
  )
}
