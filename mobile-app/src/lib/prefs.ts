import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** Choices of this phone. */
export const usePrefs = create<{ sound: boolean; station: string }>()(persist((): { sound: boolean; station: string } => ({ sound: true, station: '' }), { name: 'prefs', storage: createJSONStorage(() => AsyncStorage) }))
