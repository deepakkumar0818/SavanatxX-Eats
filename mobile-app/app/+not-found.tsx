import { Page } from '@/shop/shell'
import { Btn, EmptyNote, K, Section, T } from '@/shop/ui'

export default function NotFound() { return <Page><Section><EmptyNote><T head serif s={28}>Page not found</T><T c={K.soft} center>This page does not exist any more.</T><Btn label='Home' to='/' /></EmptyNote></Section></Page> }
