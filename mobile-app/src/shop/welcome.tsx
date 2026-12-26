import { useState } from 'react'
import { Modal, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useKept } from './store'
import { Btn, Icon, K, Logo, T, type IconName } from './ui'

const STEPS: [IconName, string, string][] = [
  ['bag', 'Order in a few taps', 'Browse the full menu, fill your cart and follow your order until it is at your door.'],
  ['qr', 'Scan at your table', 'Eating with us? Scan the QR code on your table, choose your dishes and they go straight to the kitchen. No account needed.'],
  ['shield', 'Pay the way you like', 'UPI, card or cash. Online payments are handled by Razorpay, and we never see your card details.'],
]
/** Shown once, when the app is opened for the first time. */
export function Welcome() {
  const seen = useKept((s) => s.seen)
  const [step, setStep] = useState(0)
  const { top, bottom } = useSafeAreaInsets()
  if (seen) return null
  const done = () => { useKept.setState({ seen: true }) }
  const [icon, title, text] = STEPS[step]
  return (
    <Modal visible animationType='fade' statusBarTranslucent navigationBarTranslucent onRequestClose={done}>
      <View style={{ flex: 1, backgroundColor: K.dark, paddingTop: top + 24, paddingBottom: bottom + 24, paddingHorizontal: 24, alignItems: 'center' }}>
        <View style={{ padding: 12, borderRadius: 18, backgroundColor: K.white }}><Logo height={76} /></View>
        <View style={{ flex: 1, width: '100%', maxWidth: 440, justifyContent: 'center', alignItems: 'center', gap: 18 }}>
          <View style={{ width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(232,183,106,.4)', backgroundColor: '#3a1714' }}><Icon name={icon} size={48} color={K.gold} /></View>
          <T head serif s={32} c={K.white} center>{title}</T>
          <T s={17} lh={27} c={K.sand} center>{text}</T>
        </View>
        <View accessible accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`} style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>{STEPS.map(([key], i) => <View key={key} style={{ width: i === step ? 26 : 8, height: 8, borderRadius: 4, backgroundColor: i === step ? K.gold : '#6b4a44' }} />)}</View>
        <View style={{ flexDirection: 'row', gap: 12, width: '100%', maxWidth: 440 }}>
          {step < 2 && <Btn grow kind='light' label='Skip' onPress={done} />}
          <Btn grow kind='gold' label={step < 2 ? 'Next' : 'Get started'} onPress={() => (step < 2 ? setStep(step + 1) : done())} />
        </View>
      </View>
    </Modal>
  )
}
