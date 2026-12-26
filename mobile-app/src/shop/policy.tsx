import { View } from 'react-native'
import { Page } from './shell'
import { K, PageTop, Section, T } from './ui'

type Policy = { title: string; intro: string; sections: { heading: string; text: string[] }[] }
/** The texts of website-next/src/content/policies.js. `more` is what is only true for the app. */
export const PolicyPage = ({ policy: { title, intro, sections }, more = [] }: { policy: Policy; more?: Policy['sections'] }) => (
  <Page><PageTop title={title} text={intro} /><Section style={{ maxWidth: 752 }}>{[...sections, ...more].map(({ heading, text }) => <View key={heading}><T head serif s={26} style={{ marginTop: 24, marginBottom: 10 }}>{heading}</T>{text.map((p) => <T key={p} s={18} lh={31} c={K.ink} style={{ marginBottom: 10 }}>{p}</T>)}</View>)}</Section></Page>
)
