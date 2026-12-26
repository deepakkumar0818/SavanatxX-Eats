import { useState } from 'react'
import { View } from 'react-native'
import { FAQ } from '@site/content/faq'
import { Page } from '@/shop/shell'
import { Btn, Icon, K, PageTop, Section, T, Tap } from '@/shop/ui'

export default function Faq() {
  const [open, setOpen] = useState<number[]>([0])
  return (
    <Page>
      <PageTop title='Frequently Asked Questions' text='Delivery, payment, bookings and everything in between.' />
      <Section style={{ maxWidth: 820 }}>
        {FAQ.map(({ q, a }, i) => { const on = open.includes(i); return <View key={q} style={{ borderBottomWidth: 1, borderBottomColor: K.line }}><Tap label={q} on={on} onPress={() => setOpen(on ? open.filter((x) => x !== i) : [...open, i])} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20 }}><T s={19} w={600} style={{ flex: 1 }}>{q}</T><View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}><Icon name='down' color={K.maroon} /></View></Tap>{on && <T s={17} lh={29} c={K.soft} style={{ paddingBottom: 22 }}>{a}</T>}</View> })}
        <View style={{ alignItems: 'center', gap: 14, marginTop: 48 }}><T>Still have a question?</T><Btn label='Contact Us' to='/contact' /></View>
      </Section>
    </Page>
  )
}
