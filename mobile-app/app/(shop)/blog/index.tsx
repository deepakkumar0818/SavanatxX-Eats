import { POSTS } from '@site/content/posts'
import { PostCards } from '@/shop/parts'
import { Page } from '@/shop/shell'
import { PageTop, Section } from '@/shop/ui'

export default function Blog() { return <Page><PageTop title='From Our Kitchen' text='Notes on food, coffee and good evenings.' /><Section><PostCards posts={POSTS} /></Section></Page> }
