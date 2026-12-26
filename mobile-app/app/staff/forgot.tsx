import { ScrollView, Text, View } from 'react-native'
import { Card, Screen } from '@/ui/base'

const Step = ({ n, children }: { n: number; children: string }) => <View className='mt-4 flex-row gap-3'><View className='h-7 w-7 items-center justify-center rounded-full bg-burgundy'><Text className='font-bold text-white'>{n}</Text></View><Text className='flex-1 text-[15px] leading-[22px] text-ink'>{children}</Text></View>
/** Staff logins have no email address that is checked, so a person of the restaurant gives the new password. */
export default function Forgot() {
  return (
    <Screen back title='Forgot password'>
      <ScrollView contentContainerStyle={{ padding: 16 }}><Card className='p-6'>
        <Text className='text-[18px] font-extrabold text-brown'>Your manager can give you a new one at once</Text>
        <Step n={1}>Ask the owner or manager. They sign in to this app or the staff website.</Step>
        <Step n={2}>They open More, Staff logins, choose your name and type a new password.</Step>
        <Step n={3}>Sign in with it. Then change it under your profile, so that only you know it.</Step>
        <Text className='mt-5 text-[14px] leading-[20px] text-muted'>All phones that were signed in with your old password are signed out then. If the only owner has lost the password, the person who runs the website has to help.</Text>
      </Card></ScrollView>
    </Screen>
  )
}
