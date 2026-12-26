import { useState } from 'react'
import { View } from 'react-native'
import { GALLERY } from '@site/content/gallery'
import { PhotoGrid } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { PageTop, Pill, Pills, Section } from '@/shop/ui'

const GROUPS = ['All', ...new Set(GALLERY.map((p) => p.group))]
export default function Gallery() {
  const [group, setGroup] = useState('All')
  return <Page><PageTop title='Gallery' text='The rooms, the kitchen, the plates and the parties.' /><Section><View style={{ marginBottom: 28 }}><Pills>{GROUPS.map((g) => <Pill key={g} label={g} on={g === group} onPress={() => setGroup(g)} />)}</Pills></View><PhotoGrid key={group} photos={GALLERY.filter((p) => group === 'All' || p.group === group)} /></Section></Page>
}
