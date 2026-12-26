import { View } from 'react-native'
import { Coupon, LoyaltyDetails } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { useOffers } from '@/shop/store'
import { Btn, EmptyNote, K, PageTop, Section, SectionTop, T } from '@/shop/ui'

export default function Offers() {
  const offers = useOffers()
  const rules = ['One coupon can be used per order.', 'A coupon replaces the member discount. You can still use points.', offers && `Points can pay for up to ${offers.loyalty.maxShare * 100}% of the dishes in an order.`].filter(Boolean)
  return (
    <Page>
      <PageTop title='Offers & Rewards' text='Copy a code, enter it in your cart and see the new total straight away.' />
      <Section style={{ maxWidth: 760 }}>
        <SectionTop title="Today's Coupons" />
        {offers ? <View style={{ gap: 18 }}>{offers.coupons.map((c) => <Coupon key={c.code} line {...c} />)}</View> : <EmptyNote><T c={K.soft} center>We could not load the offers. Please try again in a minute.</T></EmptyNote>}
        <View style={{ gap: 6, marginTop: 28 }}>{rules.map((r) => <T key={r as string} c={K.soft} lh={26}>•  {r}</T>)}</View>
      </Section>
      <Section back={K.cream}><SectionTop title='Loyalty Points' text='Every order you place while signed in counts.'><Btn label='See My Points' to='/account' style={{ marginTop: 6 }} /></SectionTop><LoyaltyDetails /></Section>
    </Page>
  )
}
