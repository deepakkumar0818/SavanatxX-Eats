import { View } from 'react-native'
import { ReserveBar } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { Btn, K, PageTop, Photo, Section, T } from '@/shop/ui'

/** The chapters of website-next/src/app/(site)/our-story/page.jsx */
const CHAPTERS = [
  { image: 'dining-room', alt: 'Dining room with booths and hanging plants', title: 'A table for your circle', text: ['A coterie is a small circle of people who enjoy the same things. We built a house for them, with soft light, comfortable seats and a kitchen that never feels far away.', 'Come for a quick lunch or stay for the whole evening. Either way, the table is yours.'] },
  { image: 'curries', alt: 'Two curries with fresh coriander', title: 'Fresh ingredients first', text: ['Good cooking starts before the stove is lit. We choose vegetables, herbs and meat with care, and we cook to order so your plate is hot when it reaches you.', 'We mark vegetarian dishes clearly and list the allergens we know about, so you can order with confidence.'] },
  { image: 'chef-flame', alt: 'Chef cooking over an open flame', title: 'A kitchen with experience', text: ['Our chefs taste everything, all day. They respect a classic recipe, and they know when a dish needs one more minute.'] },
  { image: 'private-dining', alt: 'Long table set with flowers for a private dinner', title: 'Hospitality, not just service', text: ['We remember that you are our guest. Someone will welcome you, look after you and ask how everything was, because we want to know.', 'If you are celebrating, tell us. We like a reason to light the candles.'] },
]
export default function Story() {
  return (
    <Page>
      <PageTop title='Our Story' text='Good food tastes better with your own people around the table.' />
      <Section style={{ maxWidth: 760, gap: 52 }}>
        {CHAPTERS.map(({ image, alt, title, text }) => <View key={title}><Photo src={`/images/site/gallery/${image}.webp`} alt={alt} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 28 }} /><T head serif s={28} c={K.maroon} style={{ marginTop: 28, marginBottom: 14 }}>{title}</T>{text.map((p) => <T key={p} s={18} lh={30} c={K.soft} style={{ marginBottom: 12 }}>{p}</T>)}</View>)}
        <Btn kind='outline' label='Look around the house' to='/gallery' style={{ alignSelf: 'center' }} />
      </Section>
      <ReserveBar />
    </Page>
  )
}
