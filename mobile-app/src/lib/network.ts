import { useEffect } from 'react'
import { AppState, Platform } from 'react-native'
import * as Network from 'expo-network'
import { focusManager, onlineManager } from '@tanstack/react-query'
import { create } from 'zustand'

export const useNetwork = create<{ online: boolean }>(() => ({ online: true }))
const setOnline = (online: boolean) => { if (useNetwork.getState().online !== online) useNetwork.setState({ online }); onlineManager.setOnline(online) }
const isOnline = (s: Network.NetworkState) => s.isConnected !== false && s.isInternetReachable !== false

/** Tells the screens when the connection is gone and stops asking the server while the app is in the background. */
export function useWatchNetwork() {
  useEffect(() => {
    Network.getNetworkStateAsync().then((s) => setOnline(isOnline(s))).catch(() => {})
    const net = Network.addNetworkStateListener((s) => setOnline(isOnline(s)))
    const app = AppState.addEventListener('change', (s) => { if (Platform.OS !== 'web') focusManager.setFocused(s === 'active') })
    return () => { net.remove(); app.remove() }
  }, [])
}
