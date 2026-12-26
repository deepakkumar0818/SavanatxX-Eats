import { useState } from 'react'
import { View } from 'react-native'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { restaurant, telLink } from '@site/config/restaurant'
import { success, warn } from '../lib/feel'
import { visit } from './shell'
import { signIn, useShop } from './store'
import { Btn, Check, Field, go, K, Popup, Problem, T } from './ui'

const email = z.email('Please check the email address')
const LOGIN = z.object({ name: z.string(), email: z.string().trim().pipe(email), password: z.string().min(1, 'Please enter your password') })
const REGISTER = LOGIN.extend({ name: z.string().trim().min(1, 'Please enter your name').max(100), password: z.string().min(8, 'At least 8 characters') })

/** The sign-in window of the website: login, new account, and what to do without the password. */
export function LoginPopup() {
  const { login, notice } = useShop()
  return login ? <Window notice={notice} /> : null
}
const close = () => useShop.setState({ login: false, notice: '' })
function Window({ notice }: { notice: string }) {
  const [state, setState] = useState<'Login' | 'Sign Up' | 'Forgot password'>('Login')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const fresh = state === 'Sign Up'
  const { control, handleSubmit, clearErrors, formState: { isSubmitting } } = useForm({ defaultValues: { name: '', email: '', password: '' }, resolver: zodResolver(fresh ? REGISTER : LOGIN) })
  const turn = (to: typeof state) => { setState(to); setError(''); clearErrors() }
  const send = handleSubmit(async ({ name, email: mail, password }) => {
    setError('')
    if (!agreed) { setError('Please agree to the Terms & Conditions and the Privacy Policy.'); return }
    try { await signIn(fresh ? 'register' : 'login', fresh ? { name, email: mail, password } : { email: mail, password }); success() } catch (e) { warn(); setError((e as Error).message) }
  })
  const read = (path: string) => { close(); go(path) }
  if (state === 'Forgot password') return (
    <Popup title='Forgot password' onClose={close} width={380}>
      <T s={15} c={K.soft}>Please contact the restaurant from your registered email address or phone number. We check that the account is yours and help you to sign in again.</T>
      <View style={{ gap: 10, marginTop: 18 }}>
        <Btn square icon='phone' label={restaurant.phone} onPress={() => visit(telLink)} style={{ alignSelf: 'stretch' }} />
        <Btn square kind='outline' icon='mail' label='Write an email' onPress={() => visit(`mailto:${restaurant.email}?subject=${encodeURIComponent('Forgot password')}`)} style={{ alignSelf: 'stretch' }} />
        <T center w={600} c={K.maroon} onPress={() => turn('Login')} style={{ padding: 10 }}>Back to login</T>
      </View>
    </Popup>
  )
  return (
    <Popup title={state} onClose={close} width={380}>
      <View style={{ gap: 14 }}>
        {notice ? <View style={{ padding: 12, borderRadius: 8, backgroundColor: K.cream }}><T s={14} c={K.soft}>{notice}</T></View> : null}
        {fresh && <Field control={control} name='name' label='Your Name' auto='name' max={100} />}
        <Field control={control} name='email' label='Your Email' type='email' />
        <Field control={control} name='password' label={fresh ? 'Password (min 8 characters)' : 'Your Password'} type='password' auto={fresh ? 'new-password' : undefined} onSubmit={() => { send() }} />
        {error ? <Problem>{error}</Problem> : null}
        <Btn square label={fresh ? 'Create Account' : 'Login'} busy={isSubmitting} onPress={() => { send() }} style={{ alignSelf: 'stretch' }} />
        <Check value={agreed} onChange={setAgreed} label='I agree to the Terms & Conditions and Privacy Policy'><T s={14} c='#5f6168'>I agree to the <T s={14} c={K.maroon} onPress={() => read('/terms')}>Terms & Conditions</T> and <T s={14} c={K.maroon} onPress={() => read('/privacy')}>Privacy Policy</T></T></Check>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}><T s={14} c='#5f6168'>{fresh ? 'Already have an account? ' : "Don't have an account? "}</T><T s={14} w={600} c={K.maroon} onPress={() => turn(fresh ? 'Login' : 'Sign Up')} style={{ paddingVertical: 10 }}>{fresh ? 'Login' : 'Sign Up'}</T></View>
        {!fresh && <T s={14} w={600} c={K.maroon} onPress={() => turn('Forgot password')} style={{ paddingVertical: 6 }}>Forgot password?</T>}
      </View>
    </Popup>
  )
}
