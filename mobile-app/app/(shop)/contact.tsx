import { useState } from 'react'
import { View } from 'react-native'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { mapLink, openingHours, restaurant, telLink } from '@site/config/restaurant'
import { FAQ } from '@site/content/faq'
import { success, warn } from '@/lib/feel'
import { Page, Social, visit } from '@/shop/shell'
import { call } from '@/shop/store'
import { Btn, card, Field, G, gradient, K, Problem, Section, T, Tap, TextLink } from '@/shop/ui'

const SUBJECTS: [string, string][] = [['general', 'General Inquiry'], ['order', 'Order Related'], ['feedback', 'Feedback'], ['complaint', 'Complaint'], ['partnership', 'Partnership'], ['careers', 'Careers'], ['other', 'Other']]
const SCHEMA = z.object({ name: z.string().trim().min(1, 'Please enter your name'), phone: z.string().trim(), email: z.string().trim().pipe(z.email('Please check the email address')), subject: z.string().min(1, 'Please choose a subject'), message: z.string().trim().min(1, 'Please write your message') })
const EMPTY = { name: '', phone: '', email: '', subject: '', message: '' }

export default function Contact() {
  const { control, handleSubmit, reset, formState: { isSubmitting } } = useForm({ defaultValues: EMPTY, resolver: zodResolver(SCHEMA) })
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  const send = handleSubmit(async (values) => { setError(''); try { await call('/api/message/add', { ...values, type: 'contact' }); success(); setSent(values.name) } catch (e) { warn(); setError((e as Error).message) } })
  const info: [string, string, string[], string][] = [['📍', 'Our Location', restaurant.address, mapLink], ['📞', 'Phone Number', [restaurant.phone], telLink], ['✉️', 'Email Address', [restaurant.email], `mailto:${restaurant.email}`], ['🕐', 'Working Hours', openingHours(), '']]
  if (sent) return <Page><Section><View style={[card, { alignItems: 'center', gap: 12, padding: 32 }]}><View style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center', borderRadius: 38, backgroundColor: K.green }}><T s={36} c={K.white}>✓</T></View><T head serif s={26}>Message Sent!</T><T center>Thank you for reaching out, {sent}!</T><T c={K.muted} center>We'll get back to you as soon as we can.</T><Btn square label='Send Another Message' onPress={() => { reset(EMPTY); setSent('') }} style={{ alignSelf: 'center', marginTop: 10 }} /></View></Section></Page>
  return (
    <Page>
      <Section top={12} style={{ maxWidth: 760, gap: 26 }}>
        <View style={[{ gap: 8, paddingVertical: 30, paddingHorizontal: 20, borderRadius: 20, backgroundColor: K.maroon }, gradient(G.hero)]}><T head serif s={26} c={K.white} center>Get in Touch</T><T s={15} c={K.white} center>We'd love to hear from you. Send us a message and we'll respond as soon as possible.</T></View>
        <View style={[card, { gap: 16, padding: 22 }]}>
          <T head s={22} w={600}>Send us a Message</T>
          <Field control={control} name='name' label='Full Name *' auto='name' max={100} />
          <Field control={control} name='phone' label='Phone Number' type='tel' />
          <Field control={control} name='email' label='Email Address *' type='email' />
          <Field control={control} name='subject' label='Subject *' options={SUBJECTS} placeholder='Select a subject' />
          <Field control={control} name='message' label='Your Message *' type='area' rows={5} max={2000} placeholder='Write your message here...' />
          {error ? <Problem>{error}</Problem> : null}
          <Btn square icon='send' label='Send Message' busy={isSubmitting} onPress={() => { send() }} style={{ alignSelf: 'stretch' }} />
        </View>
        <View style={[{ gap: 14, padding: 22, borderRadius: 20, backgroundColor: K.dark }, gradient(G.dark)]}>
          <View><T head serif s={26} c={K.white}>Contact Information</T><T s={15} c='#d9c6ba'>Reach out to us through any of these channels</T></View>
          {info.map(([emoji, title, lines, to]) => { const inside = <><T s={24}>{emoji}</T><View style={{ flex: 1 }}><T w={600} c={K.white}>{title}</T>{lines.map((l) => <T key={l} s={14} c='#d9c6ba'>{l}</T>)}</View></>; const look = { flexDirection: 'row', gap: 16, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.12)', borderRadius: 14, backgroundColor: 'rgba(255,255,255,.07)' } as const; return to ? <Tap key={title} role='link' label={`${title}: ${lines.join(', ')}`} onPress={() => visit(to)} style={look}>{inside}</Tap> : <View key={title} style={look}>{inside}</View> })}
          <T w={600} c={K.white} style={{ marginTop: 10 }}>Follow Us</T><View style={{ flexDirection: 'row', gap: 10 }}><Social size={20} color={K.white} round /></View>
        </View>
        <View style={{ alignItems: 'center', gap: 16, marginTop: 12 }}><T head serif s={24}>Find Us Here</T><T c={K.soft} center>{restaurant.address.join(', ')}</T><Btn icon='pin' label='Open in Maps' onPress={() => visit(mapLink)} style={{ alignSelf: 'center' }} /></View>
        <View style={{ gap: 14, marginTop: 12 }}><T head serif s={24} center>Frequently Asked Questions</T>{FAQ.slice(0, 4).map(({ q, a }) => <View key={q} style={[card, { gap: 6, padding: 18 }]}><T w={600}>❓  {q}</T><T s={14} c={K.muted}>{a}</T></View>)}<TextLink arrow={false} label='Read all questions' to='/faq' /></View>
      </Section>
    </Page>
  )
}
