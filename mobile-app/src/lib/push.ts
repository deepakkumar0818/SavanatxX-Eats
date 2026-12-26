import { useEffect } from 'react'
import { Platform } from 'react-native'
import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { router, type Href } from 'expo-router'
import { create } from 'zustand'
import { call, deviceKey, useShop } from '../shop/store'
import { post } from './api'
import { MODULES, mayOpen } from './modules'
import { changed } from './queries'
import { branchNow, useSession } from './session'
import { secure } from './storage'

type State = { text: string; on: boolean; canAsk: boolean }
const OFF: State = { text: 'Not switched on', on: false, canAsk: true }
/** What the profile page of the staff and the account page of a customer say about notifications on this phone. */
export const usePushState = create<State>(() => OFF)
export const useOrderNews = create<State>(() => OFF)
const phone = Platform.OS !== 'web'

if (phone) {
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) })
  if (Platform.OS === 'android') Notifications.setNotificationChannelAsync('orders', { name: 'Orders and requests', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 400, 200, 400], sound: 'default', lightColor: '#8F1D1D' }).catch(() => {})
}

/** Registers this phone with `save`. The phone asks for permission only when `askPerson` is set. */
async function register(askPerson: boolean, save: (token: string) => Promise<{ on: boolean }>): Promise<State> {
  const say = (text: string, on = false, canAsk = false) => ({ text, on, canAsk })
  if (!phone) return say('Only in the installed app')
  if (!Device.isDevice) return say('Not possible on an emulator')
  let { granted, canAskAgain } = await Notifications.getPermissionsAsync()
  if (!granted && askPerson) ({ granted, canAskAgain } = await Notifications.requestPermissionsAsync())
  if (!granted) return say(canAskAgain ? 'Not switched on' : 'Switched off in the settings of the phone', false, true)
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
  if (!projectId) return say('This build has no notification service yet')
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId })
    const { on } = await save(token)
    return on ? say('Switched on', true) : say('The server is not set up for notifications yet')
  } catch (error) { return say(`Not possible right now: ${(error as Error).message}`, false, true) }
}
export const registerPush = async (askPerson: boolean) => usePushState.setState(await register(askPerson, async (token) => {
  const answer = await post('/me/device', { token })
  await secure.set('push-token', token)
  return answer
}))

/* Customers: news about their own orders only, and only after they switched it on themselves. */
const WISH = 'customer-news'
export async function followOrders(askPerson: boolean) {
  if (!askPerson && (await secure.get(WISH)) !== useShop.getState().user?._id) return
  const state = await register(askPerson, async (token) => {
    const answer = await call('/api/user/device', { token })
    await secure.set(deviceKey, token)
    await secure.set(WISH, useShop.getState().user?._id ?? '')
    return answer
  })
  useOrderNews.setState(state)
}
export async function unfollowOrders() {
  const token = await secure.get(deviceKey)
  if (token) await call('/api/user/device/remove', { token })
  await Promise.all([secure.remove(deviceKey), secure.remove(WISH)])
  useOrderNews.setState(OFF)
}

/** Only pages of this app that the person may open, whatever a notification says. */
function open(path: unknown) {
  const text = String(path ?? '')
  if (/^\/order\/[\w-]{8,64}$/.test(text)) { router.push(text as Href); return }
  const key = text.replace(/^\//, '')
  if (MODULES.some((m) => m.key === key) && mayOpen(useSession.getState().me, key)) router.navigate(`/staff/${key}` as Href)
}
export function usePush() {
  const { state } = useSession()
  const { ready, user } = useShop()
  const branch = useSession((s) => (s.me ? `${s.me.id}/${branchNow()}` : ''))
  useEffect(() => { if (state === 'in') registerPush(false) }, [state, branch])
  useEffect(() => { if (user?._id) followOrders(false); else useOrderNews.setState(OFF) }, [user?._id])
  const started = ready && state !== 'loading'
  useEffect(() => {
    if (!started || !phone) return undefined
    const first = Notifications.getLastNotificationResponse()
    if (first) { Notifications.clearLastNotificationResponse(); open(first.notification.request.content.data?.path) }
    const tapped = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data?.path))
    const came = Notifications.addNotificationReceivedListener(() => { changed() })
    return () => { tapped.remove(); came.remove() }
  }, [started])
}
