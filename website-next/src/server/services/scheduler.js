import { query } from "../config/db.js";
import { jobRuns } from "../db/tables.js";
import { localDateKey, localHour, startOfLocalDay } from "../utils/time.js";
import { notify } from "./whatsapp.js";

const REPORT_HOUR = 23;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's dine-in orders and the money received for them (tips excluded). */
export async function getTodaySales(now = new Date()) {
    const since = startOfLocalDay(now);
    const [orders, sales] = await Promise.all([
        query("select count(*) from coterie.dine_orders where created_at >= $1 and status <> 'Cancelled'", [since]),
        query(
            `select coalesce(sum(amount), 0) as total, coalesce(sum(tip), 0) as tips
               from coterie.dine_payments where status = 'paid' and paid_at >= $1`,
            [since]
        )
    ]);
    return { orders: orders.rows[0].count, ...sales.rows[0] };
}

async function askForRatings(now) {
    for (;;) {
        // Claim one bill at a time so a guest is never asked twice
        const { rows: [bill] } = await query(
            `update coterie.dine_bills set rating_asked_at = $1
              where id = (
                  select id from coterie.dine_bills
                   where status = 'paid' and rating is null and rating_asked_at is null
                     and rating_due_at between $2 and $1
                   limit 1 for update skip locked)
             returning phone`,
            [now, new Date(now.getTime() - DAY_MS)]
        );
        if (!bill) return;
        await notify.askRating(bill.phone);
    }
}

async function sendDailyReport(now) {
    if (localHour(now) < REPORT_HOUR) return;
    const claimed = await jobRuns.create({ _id: `daily-report-${localDateKey(now)}` }, { skipDuplicate: true });
    if (!claimed) return; // already sent today
    const { orders, total } = await getTodaySales(now);
    await notify.dailyReport(orders, total);
}

export async function runJobs(now = new Date()) {
    await askForRatings(now);
    await sendDailyReport(now);
}

export function startScheduler() {
    if (globalThis.coterieScheduler) return;
    let running = false;
    globalThis.coterieScheduler = setInterval(async () => {
        if (running) return;
        running = true;
        try {
            await runJobs();
        } catch (error) {
            console.error("Scheduled job failed:", error.message);
        } finally {
            running = false;
        }
    }, 60 * 1000);
}
