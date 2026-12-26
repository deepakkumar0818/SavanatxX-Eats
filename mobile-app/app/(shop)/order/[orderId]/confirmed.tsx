import { useLocalSearchParams } from 'expo-router'
import { OrderConfirmed } from '@/shop/orderPages'

export default function Confirmed() { return <OrderConfirmed id={useLocalSearchParams<{ orderId: string }>().orderId} /> }
