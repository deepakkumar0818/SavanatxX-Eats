import { View } from 'react-native'
import { Stack, usePathname } from 'expo-router'
import { LoginPopup } from '@/shop/login'
import { Header } from '@/shop/shell'
import { K } from '@/shop/ui'
import { Welcome } from '@/shop/welcome'

export const unstable_settings = { initialRouteName: 'index' }
/** The customer side: the header of the website above its pages. The pages of a table stand alone, as on the website. */
export default function ShopLayout() {
  const alone = /^\/(t|receipt|scan)(\/|$)/.test(usePathname())
  return (
    <View style={{ flex: 1, backgroundColor: K.white }}>
      {!alone && <Header />}
      <View style={{ flex: 1 }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: K.white }, animation: 'fade' }} /></View>
      {!alone && <><LoginPopup /><Welcome /></>}
    </View>
  )
}
