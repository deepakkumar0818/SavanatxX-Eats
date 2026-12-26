import { View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Checkout } from '@/features/checkout'
import type { Row } from '@/lib/api'
import { MENU, useLoad } from '@/lib/queries'
import { Loaded, Screen } from '@/ui/base'

export default function CheckoutScreen() {
  const menu = useLoad(MENU)
  const { bottom } = useSafeAreaInsets()
  return <Screen back title='Order'>{menu.data ? <View style={{ flex: 1, paddingBottom: bottom }}><Checkout data={menu.data as Row} onSent={() => router.back()} /></View> : <View className='p-4'><Loaded from={menu}>{() => null}</Loaded></View>}</Screen>
}
