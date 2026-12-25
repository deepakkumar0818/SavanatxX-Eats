import crypto from 'crypto'
import { Router } from 'express'
import { runJobs } from '../services/scheduler.js'
import { businessRoutes } from './api-business.ts'
import { floorRoutes } from './api-floor.ts'
import { orderRoutes } from './api-orders.ts'
import { peopleRoutes } from './api-people.ts'
import { stockRoutes } from './api-stock.ts'

/** Everything under /api/erp. See docs/API_DOCUMENTATION.md. */
const erp = Router()
erp.use(orderRoutes, floorRoutes, stockRoutes, peopleRoutes, businessRoutes)

const sha = (s: string) => crypto.createHash('sha256').update(s).digest()
/** For Vercel Cron or any other timer: reminders, repeats, daily report. */
erp.get('/jobs', async (req, res) => {
  const secret = process.env.CRON_SECRET
  if (!secret || !crypto.timingSafeEqual(sha(String(req.headers.authorization || '')), sha(`Bearer ${secret}`))) { res.sendStatus(401); return }
  try {
    await runJobs()
    res.json({ success: true })
  } catch (error: any) {
    console.error('Jobs:', error.message)
    res.status(500).json({ success: false })
  }
})
export default erp
