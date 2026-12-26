import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { formatPostDate, POSTS } from '@site/content/posts'
import { PostCards } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { Btn, EmptyNote, K, Photo, Section, SectionTop, T, TextLink } from '@/shop/ui'

export default function Post() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const post = POSTS.find((p) => p.slug === slug)
  if (!post) return <Page><Section><EmptyNote><T c={K.soft}>We could not find this post.</T><Btn label='All posts' to='/blog' /></EmptyNote></Section></Page>
  return (
    <Page>
      <Section top={40} style={{ maxWidth: 760 }}>
        <T c={K.soft} center>{formatPostDate(post.date)}</T><T head serif s={33} center style={{ marginTop: 10, marginBottom: 32 }}>{post.title}</T>
        <Photo src={post.image} alt={post.imageAlt} style={{ width: '100%', aspectRatio: 1.34, borderRadius: 20, marginBottom: 36 }} />
        {post.sections.map((s: { heading?: string; text: string[] }, i) => <View key={i}>{s.heading ? <T head serif s={26} style={{ marginTop: 28, marginBottom: 10 }}>{s.heading}</T> : null}{s.text.map((p) => <T key={p} s={18} lh={31} style={{ marginBottom: 10 }}>{p}</T>)}</View>)}
        <Btn label={post.link.label} to={post.link.href} style={{ marginTop: 28 }} />
      </Section>
      <Section top={0}><SectionTop title='More From Our Kitchen'><TextLink arrow={false} label='All posts' to='/blog' /></SectionTop><PostCards posts={POSTS.filter((p) => p !== post)} /></Section>
    </Page>
  )
}
