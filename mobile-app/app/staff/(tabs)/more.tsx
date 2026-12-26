import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { router, type Href } from 'expo-router'
import { API_URL } from '@/lib/api'
import { mayOpen, MODULES } from '@/lib/modules'
import { branchNow, useCan, useSession } from '@/lib/session'
import { tap } from '@/lib/feel'
import { Card, Screen, Small, Title, useWide } from '@/ui/base'
import { Select } from '@/ui/form'
import { C } from '@/ui/theme'

/** Parts of the ERP that stay on the website, see MOBILE_DATABASE_MAPPING.md */
const WEB: [path: string, label: string, need: string[]][] = [['recipes', 'Recipes and food cost', ['recipes.view']], ['offers', 'Offers and coupons', ['offers.manage']], ['parties', 'Party bookings', ['events.manage']], ['campaigns', 'WhatsApp campaigns', ['messages.view']], ['messages', 'Enquiries', ['messages.view']], ['team', 'Shifts, attendance, salaries', ['staff.view']], ['expenses', 'Expenses', ['expenses.view']], ['activity', 'Activity log', ['audit.view']]]
export default function More() {
  const { me, branches, chooseBranch } = useSession()
  const can = useCan()
  const wide = useWide()
  const web = WEB.filter(([, , need]) => can(...need))
  return (
    <Screen title='More'>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <Card label='Your profile' onPress={() => router.push('/staff/profile')}><View className='flex-row items-center gap-3'><View className='h-12 w-12 items-center justify-center rounded-full bg-burgundy'><Text className='text-[19px] font-extrabold text-white'>{(me?.name ?? '?')[0].toUpperCase()}</Text></View><View className='flex-1'><Text className='text-[17px] font-extrabold text-ink'>{me?.name}</Text><Small>{me?.role}</Small></View><Ionicons name='chevron-forward' size={20} color={C.muted} /></View></Card>
        {branches.length > 1 && <View className='mt-4'><Select label='Branch' value={branchNow()} onChange={(id) => { chooseBranch(id) }} options={branches.map((b) => [b.id, b.name])} /></View>}
        {[...new Set(MODULES.map((m) => m.group))].map((group) => {
          const items = MODULES.filter((m) => m.group === group && mayOpen(me, m.key))
          return items.length ? <View key={group}><Title>{group}</Title><View className='flex-row flex-wrap gap-3'>{items.map((m) => (
            <View key={m.key} style={{ width: wide ? '23%' : '30.5%' }}><Card label={m.label} onPress={() => router.navigate(`/staff/${m.key}` as Href)} className='min-h-[104px] items-center justify-center px-2'><Ionicons name={m.icon} size={27} color={C.burgundy} /><Text className='mt-2 text-center text-[13px] font-bold text-ink'>{m.short ?? m.label}</Text></Card></View>
          ))}</View></View> : null
        })}
        {web.length > 0 && <><Title>On the staff website</Title><Small className='mb-2'>These open in the browser with their own sign-in.</Small><Card>{web.map(([path, label], i) => <Pressable key={path} accessibilityRole='link' onPress={() => { tap(); Linking.openURL(`${API_URL}/admin/${path}`) }} className={`min-h-[48px] flex-row items-center ${i ? 'border-t border-line' : ''}`}><Text className='flex-1 text-[15px] font-semibold text-ink'>{label}</Text><Ionicons name='open-outline' size={18} color={C.muted} /></Pressable>)}</Card></>}
      </ScrollView>
    </Screen>
  )
}
