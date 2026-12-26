import { Platform, Vibration } from 'react-native'
import * as Haptics from 'expo-haptics'

const phone = Platform.OS !== 'web'
export const tap = () => { if (phone) Haptics.selectionAsync().catch(() => {}) }
export const success = () => { if (phone) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}) }
export const warn = () => { if (phone) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}) }
/** Long enough to be felt in a pocket or on a shelf in the kitchen */
export const buzz = () => { if (phone) Vibration.vibrate([0, 400, 200, 400]) }
