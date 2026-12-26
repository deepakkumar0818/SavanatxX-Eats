import { useEffect, useRef, useState } from 'react'
import { View, type ScrollViewInstance } from 'react-native'
import { zodResolver } from '@hookform/resolvers/zod'
import { useLocalSearchParams } from 'expo-router'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { restaurant, telLink } from '@site/config/restaurant'
import { EVENT_TYPES } from '@site/content/events'
import { localToday } from '@site/utils/timeSlots'
import { success, warn } from '@/lib/feel'
import { EventCards } from '@/shop/parts'
import { Page, visit } from '@/shop/shell'
import { call } from '@/shop/store'
import { Btn, Field, K, PageTop, Problem, Section, T } from '@/shop/ui'

const OCCASIONS = [...EVENT_TYPES.map((e) => e.name), 'Other']
const SCHEMA = z.object({ subject: z.string(), eventDate: z.string().min(1, 'Please choose a date'), guests: z.string().trim().refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 1000, 'Please enter a number from 1 to 1000'), name: z.string().trim().min(1, 'Please enter your name'), phone: z.string().trim().refine((v) => v.replace(/\D/g, '').length >= 10, 'Please check the phone number'), email: z.string().trim().refine((v) => !v || z.email().safeParse(v).success, 'Please check the email address'), message: z.string() })
const EMPTY = { subject: OCCASIONS[0], eventDate: '', guests: '', name: '', phone: '', email: '', message: '' }

export default function Events() {
  const { type } = useLocalSearchParams<{ type?: string }>()
  const { control, handleSubmit, reset, setValue, formState: { isSubmitting } } = useForm({ defaultValues: EMPTY, resolver: zodResolver(SCHEMA) })
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')
  const scroll = useRef<ScrollViewInstance>(null)
  const place = useRef(0)
  const down = () => scroll.current?.scrollTo({ y: place.current, animated: true })
  // A kind of event that was tapped on this page or on the home page is chosen already
  useEffect(() => { if (type && OCCASIONS.includes(type)) { setValue('subject', type); const t = setTimeout(down, 400); return () => clearTimeout(t) } return undefined }, [type, setValue])
  const send = handleSubmit(async (values) => { setError(''); try { await call('/api/message/add', { ...values, type: 'event' }); success(); setSent(values.name) } catch (e) { warn(); setError((e as Error).message) } })
  return (
    <Page scroll={scroll}>
      <PageTop title='Events & Celebrations' text='Planning something special? Tell us the date and the number of guests, and we will help with the table and the menu.'><Btn kind='gold' label='Book Your Event' onPress={down} /></PageTop>
      <Section bottom={0}><EventCards /></Section>
      <View onLayout={(e) => { place.current = e.nativeEvent.layout.y + 20 }}><Section style={{ maxWidth: 760 }}>
        <View style={{ gap: 18, padding: 20, borderWidth: 1, borderColor: K.line, borderRadius: 20 }}>
          {sent ? <><T head serif s={24}>Thank you, {sent}!</T><T c={K.soft}>We have your enquiry and will contact you to plan the details. Your date is not booked until we confirm it.</T><Btn square label='Send another enquiry' onPress={() => { reset(EMPTY); setSent('') }} /></> : <>
            <T head serif s={24}>Tell us about your event</T>
            <Field control={control} name='subject' label='Occasion' options={OCCASIONS} />
            <Field control={control} name='eventDate' label='Date' type='date' min={localToday()} />
            <Field control={control} name='guests' label='Number of guests' type='number' max={4} />
            <Field control={control} name='name' label='Your name' auto='name' max={100} />
            <Field control={control} name='phone' label='Phone' type='tel' />
            <Field control={control} name='email' label='Email (optional)' type='email' />
            <Field control={control} name='message' label='Anything else we should know? (optional)' type='area' max={2000} placeholder='Time, favourite dishes, cake, decoration, allergies' />
            {error ? <Problem>{error}</Problem> : null}
            <Btn square label='Send enquiry' busy={isSubmitting} onPress={() => { send() }} />
            <T>Prefer to talk? Call <T onPress={() => visit(telLink)} style={{ textDecorationLine: 'underline' }}>{restaurant.phone}</T>.</T>
          </>}
        </View>
      </Section></View>
    </Page>
  )
}
