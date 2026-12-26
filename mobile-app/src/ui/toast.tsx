import { useEffect } from 'react'
import { Pressable, Text } from 'react-native'
import Animated, { FadeInDown, FadeInUp, FadeOutDown, FadeOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { create } from 'zustand'

type Tone = 'good' | 'bad' | 'add' | 'remove'
const useToast = create<{ text: string; tone: Tone; n: number }>(() => ({ text: '', tone: 'good', n: 0 }))
export const toast = (text: string, tone: Tone = 'good') => useToast.setState(({ n }) => ({ text, tone, n: n + 1 }))

export function Toast() {
  const { text, tone, n } = useToast()
  const { top, bottom } = useSafeAreaInsets()
  useEffect(() => {
    if (!text) return undefined
    const timer = setTimeout(() => useToast.setState({ text: '' }), tone === 'bad' ? 5000 : 2500)
    return () => clearTimeout(timer)
  }, [text, tone, n])
  if (!text) return null
  // A change of the customer's cart is told at the bottom, as on the website
  if (tone === 'add' || tone === 'remove') return (
    <Animated.View key={n} pointerEvents='box-none' entering={FadeInDown} exiting={FadeOutDown} style={{ position: 'absolute', bottom: bottom + 20, left: 16, right: 16, zIndex: 100, alignItems: 'center' }}>
      <Pressable accessibilityRole='alert' onPress={() => useToast.setState({ text: '' })} style={{ minWidth: 260, maxWidth: 420, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 10, borderLeftWidth: 4, borderLeftColor: tone === 'add' ? '#60b246' : '#861919', backgroundColor: tone === 'add' ? '#1c2a0e' : '#2b100e' }}>
        <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 14, color: '#fff' }}>{text}</Text>
      </Pressable>
    </Animated.View>
  )
  return (
    <Animated.View key={n} entering={FadeInUp} exiting={FadeOutUp} style={{ position: 'absolute', top: top + 10, left: 16, right: 16, zIndex: 100, alignItems: 'center' }}>
      <Pressable accessibilityRole='alert' onPress={() => useToast.setState({ text: '' })} className={`max-w-xl rounded-2xl px-5 py-3.5 ${tone === 'bad' ? 'bg-[#B3261E]' : 'bg-brown'}`}>
        <Text className='text-center text-[15px] font-semibold text-white'>{text}</Text>
      </Pressable>
    </Animated.View>
  )
}
