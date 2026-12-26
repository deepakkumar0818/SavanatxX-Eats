import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

/** The encrypted store of Android. The browser preview for developers has none, so there things last until the tab closes. */
const memory = new Map<string, string>()
const web = Platform.OS === 'web'
export const secure = {
  get: async (key: string) => (web ? memory.get(key) ?? null : SecureStore.getItemAsync(key)),
  set: async (key: string, value: string) => { if (web) memory.set(key, value); else await SecureStore.setItemAsync(key, value) },
  remove: async (key: string) => { if (web) memory.delete(key); else await SecureStore.deleteItemAsync(key) },
}
