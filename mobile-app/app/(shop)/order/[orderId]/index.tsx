import { useLocalSearchParams } from 'expo-router'
import { TrackOrder } from '@/shop/orderPages'

export default function Track() { return <TrackOrder id={useLocalSearchParams<{ orderId: string }>().orderId} /> }
