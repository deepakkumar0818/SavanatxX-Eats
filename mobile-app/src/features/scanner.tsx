import { useRef, useState } from 'react'
import { Linking, StyleSheet, Text, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { success, warn } from '../lib/feel'
import { Button } from '../ui/base'

/** The printed codes hold https://…/t/<secret>. Any other code is not ours. */
export const tokenOf = (text: string) => /\/t\/([\w-]{8,200})\/?(?:[?#].*)?$/.exec(text.trim())?.[1] ?? ''
/** The camera for the code of a table, for staff and for customers. `onToken` throws when the server does not know the table. */
export function Scanner({ onToken }: { onToken: (token: string) => Promise<void> }) {
  const [permission, ask] = useCameraPermissions()
  const [message, setMessage] = useState('Hold the camera over the QR code of a table')
  const waiting = useRef(false)
  const read = async (text: string) => {
    if (waiting.current) return
    waiting.current = true
    try {
      const token = tokenOf(text)
      if (!token) throw new Error('This is not the QR code of a table.')
      await onToken(token)
      success()
    } catch (error) { warn(); setMessage((error as Error).message); setTimeout(() => { waiting.current = false }, 2000) }
  }
  if (!permission) return null
  if (!permission.granted) return <View className='flex-1 justify-center gap-4 p-8'><Text className='text-center text-[16px] leading-[23px] text-ink'>The camera is only used to read the QR code of a table. No picture is stored.</Text><Button icon='camera-outline' label='Allow the camera' onPress={() => { if (permission.canAskAgain) ask(); else Linking.openSettings() }} /></View>
  return (
    <View className='flex-1 bg-black'>
      <CameraView style={StyleSheet.absoluteFill} facing='back' barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { read(data) }} />
      <View pointerEvents='none' className='flex-1 items-center justify-center'><View className='h-64 w-64 rounded-[32px] border-4 border-white' /></View>
      <View className='bg-black/60 p-5'><Text accessibilityLiveRegion='polite' className='text-center text-[16px] font-semibold text-white'>{message}</Text></View>
    </View>
  )
}
