import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MODULES, tabsFor } from '@/lib/modules'
import { useSession } from '@/lib/session'
import { C } from '@/ui/theme'

export default function TabsLayout() {
  const me = useSession((s) => s.me)
  const { bottom } = useSafeAreaInsets()
  const shown = tabsFor(me)
  // The chosen four first, "More" next to them; every other screen exists without a place in the bar
  const rest = MODULES.filter((m) => !shown.includes(m))
  return (
    <Tabs backBehavior='history'
      screenOptions={{ headerShown: false, tabBarActiveTintColor: C.burgundy, tabBarInactiveTintColor: C.muted, tabBarHideOnKeyboard: true, tabBarLabelStyle: { fontSize: 12, fontWeight: '700' }, tabBarStyle: { height: 64 + bottom, paddingTop: 6, backgroundColor: C.white, borderTopColor: C.line }, sceneStyle: { backgroundColor: C.cream } }}>
      <Tabs.Screen name='index' options={{ href: null }} />
      {shown.map((m) => <Tabs.Screen key={m.key} name={m.key} options={{ title: m.short ?? m.label, tabBarAccessibilityLabel: m.label, tabBarIcon: ({ color, focused }) => <Ionicons name={(focused ? m.icon.replace('-outline', '') : m.icon) as typeof m.icon} size={23} color={String(color)} /> }} />)}
      <Tabs.Screen name='more' options={{ title: 'More', tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'menu' : 'menu-outline'} size={25} color={String(color)} /> }} />
      {rest.map((m) => <Tabs.Screen key={m.key} name={m.key} options={{ href: null, title: m.label }} />)}
    </Tabs>
  )
}
