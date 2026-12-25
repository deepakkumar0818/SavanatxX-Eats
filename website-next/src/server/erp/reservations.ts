import { UserError } from '../utils/UserError.js'
import { getSettings } from './settings.ts'

/** When a booking starts and when its table is free again (stay plus time to clear up). Times are India time. */
export async function bookingTimes(date: string, time: string, branchId = 'main', durationMins?: number) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(time).trim())
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new UserError('Please choose a date and time.')
  const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0)
  const startsAt = new Date(Date.parse(`${date}T${String(hour).padStart(2, '0')}:${match[2]}:00Z`) - 330 * 60000)
  const { booking } = await getSettings(branchId)
  return { startsAt, endsAt: new Date(+startsAt + ((durationMins ?? booking.durationMins) + booking.bufferMins) * 60000) }
}
