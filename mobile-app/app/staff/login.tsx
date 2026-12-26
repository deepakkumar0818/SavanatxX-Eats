import { useState } from 'react'
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { z } from 'zod'
import { warn } from '@/lib/feel'
import { useSession } from '@/lib/session'
import { Button, Card, OfflineBar, Small } from '@/ui/base'
import { Input, Label } from '@/ui/form'

const schema = z.object({ username: z.string().trim().max(40), password: z.string().min(1, 'Please enter your password').max(200) })
export default function Login() {
  const { signIn, notice } = useSession()
  const { top, bottom } = useSafeAreaInsets()
  const [error, setError] = useState('')
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm({ defaultValues: { username: '', password: '' }, resolver: zodResolver(schema) })
  const send = handleSubmit(async ({ username, password }) => { setError(''); try { await signIn(username, password) } catch (e) { warn(); setError((e as Error).message) } })
  return (
    <KeyboardAvoidingView behavior='padding' className='flex-1 bg-[#761212]'>
      <ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingTop: top + 20, paddingBottom: bottom + 20, paddingHorizontal: 20 }}>
        <Image source={require('../../assets/splash.png')} accessibilityLabel='The Coterie House' contentFit='contain' style={{ width: 230, height: 142, marginBottom: 20 }} />
        <View className='w-full max-w-[420px]'>
          <OfflineBar />
          <Card className='p-6'>
            <Text accessibilityRole='header' className='text-[23px] font-extrabold text-brown'>Staff login</Text>
            <Small className='mb-5'>Use the same login as on the staff website.</Small>
            <Controller control={control} name='username' render={({ field }) => <View className='mb-4'><Label>User name</Label><Input label='User name' keyboard='email-address' value={field.value} onChange={field.onChange} /></View>} />
            <Controller control={control} name='password' render={({ field }) => <View className='mb-4'><Label>Password</Label><Input label='Password' secret value={field.value} onChange={field.onChange} bad={Boolean(errors.password)} /></View>} />
            {error || errors.password || notice ? <Text accessibilityRole='alert' className='mb-4 text-[14px] font-semibold text-[#B3261E]'>{error || errors.password?.message || notice}</Text> : null}
            <Button label='Sign in' busy={isSubmitting} onPress={() => { send() }} />
            <View className='mt-1'><Button kind='ghost' label='Forgot password?' onPress={() => router.push('/staff/forgot')} /><Button kind='ghost' icon='arrow-back' label='Back to the restaurant' onPress={() => router.replace('/')} /></View>
          </Card>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
