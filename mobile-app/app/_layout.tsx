import '../global.css'
import { useEffect, useState } from 'react'
import { useFonts } from 'expo-font'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { router, Stack, usePathname } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular'
import { Outfit_500Medium } from '@expo-google-fonts/outfit/500Medium'
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold'
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold'
import { PlayfairDisplay_600SemiBold } from '@expo-google-fonts/playfair-display/600SemiBold'
import { useWatchNetwork } from '@/lib/network'
import { usePush } from '@/lib/push'
import { persistOptions, queryClient } from '@/lib/queries'
import { useSession } from '@/lib/session'
import { startShop } from '@/shop/store'
import { Questions } from '@/ui/sheet'
import { Toast } from '@/ui/toast'

export { ErrorBoundary } from 'expo-router'
SplashScreen.preventAutoHideAsync().catch(() => {})

/** Two sides in one app: customers at "/", staff at "/staff". Each has its own login and its own look. */
function App() {
  const [fonts, broken] = useFonts({ Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold, PlayfairDisplay_600SemiBold })
  const [begun, setBegun] = useState(false)
  const state = useSession((s) => s.state)
  const path = usePathname()
  useWatchNetwork()
  usePush()
  useEffect(() => { useSession.getState().start(); startShop() }, [])
  const ready = (fonts || Boolean(broken)) && state !== 'loading'
  // A phone where a member of staff is signed in opens where they work; later they can go to both sides
  useEffect(() => {
    if (!ready || begun) return
    setBegun(true)
    if (state === 'in' && path === '/') router.replace('/staff')
    SplashScreen.hideAsync().catch(() => {})
  }, [ready, begun, state, path])
  return (
    <>
      <StatusBar style={path.startsWith('/staff') ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}><Stack.Screen name='(shop)' /><Stack.Screen name='staff' /></Stack>
    </>
  )
}
export default function Root() {
  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <App />
        <Questions />
        <Toast />
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  )
}
