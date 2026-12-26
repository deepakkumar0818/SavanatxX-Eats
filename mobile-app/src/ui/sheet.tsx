import { useState, type ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { create } from 'zustand'
import { Button, IconButton, useWide } from './base'
import { Input } from './form'
import { Toast } from './toast'

/** Slides in from below; on a tablet it stands in the middle. The back button of Android closes it. */
export function Sheet({ title, onClose, children, footer, busy, scroll = true }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; busy?: boolean; scroll?: boolean }) {
  const { bottom, top } = useSafeAreaInsets()
  const wide = useWide()
  const close = () => { if (!busy) onClose() }
  return (
    <Modal visible transparent animationType={wide ? 'fade' : 'slide'} statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView behavior='padding' className={`flex-1 ${wide ? 'items-center justify-center' : 'justify-end'}`}>
        <Pressable accessible={false} importantForAccessibility='no' onPress={close} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(36,23,20,0.5)' }} />
        <View accessibilityViewIsModal style={{ maxHeight: '92%', marginTop: top, ...(wide ? { width: 620 } : { width: '100%' }) }} className={`bg-cream ${wide ? 'rounded-3xl' : 'rounded-t-[28px]'}`}>
          {!wide && <View className='mt-2 h-1 w-10 self-center rounded-full bg-[#D8CBB8]' />}
          <View className='flex-row items-center pb-1 pl-5 pr-2 pt-2'>
            <Text accessibilityRole='header' numberOfLines={2} className='flex-1 text-[19px] font-extrabold text-brown'>{title}</Text>
            <IconButton icon='close' label='Close' onPress={close} />
          </View>
          {scroll ? <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps='handled' contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: footer ? 12 : bottom + 20 }}>{children}</ScrollView>
            : <View style={{ flexShrink: 1, paddingHorizontal: 20, paddingBottom: bottom + 12 }}>{children}</View>}
          {footer && <View className='border-t border-line px-5 pt-3' style={{ paddingBottom: Math.max(bottom, 12) + 4 }}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
      <Toast />
    </Modal>
  )
}

type Question = { title: string; text?: string; yes: string; danger?: boolean; reason?: string }
const useQuestion = create<{ now: (Question & { answer: (v: string | false) => void }) | null }>(() => ({ now: null }))
/** Asks before something happens. Gives the written reason, "yes" when none is needed, or false. */
export const ask = (question: Question) => new Promise<string | false>((answer) => useQuestion.setState({ now: { ...question, answer } }))
export function Questions() {
  const now = useQuestion((s) => s.now)
  const [reason, setReason] = useState('')
  if (!now) return null
  const end = (value: string | false) => { useQuestion.setState({ now: null }); setReason(''); now.answer(value) }
  return (
    <Sheet title={now.title} onClose={() => end(false)} footer={
      <View className='flex-row gap-3'><Button grow kind='plain' label='Go back' onPress={() => end(false)} /><Button grow kind={now.danger ? 'danger' : 'primary'} label={now.yes} disabled={Boolean(now.reason) && !reason.trim()} onPress={() => end(now.reason ? reason.trim() : 'yes')} /></View>}>
      {now.text ? <Text className='mb-3 text-[15px] leading-[22px] text-ink'>{now.text}</Text> : null}
      {now.reason ? <Input label={now.reason} placeholder={now.reason} value={reason} onChange={setReason} max={300} /> : null}
    </Sheet>
  )
}
