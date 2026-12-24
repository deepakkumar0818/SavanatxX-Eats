// The restaurant's local time, whatever timezone the server runs in. Default: India (UTC+5:30).
const offsetMs = () => Number(process.env.TZ_OFFSET_MINUTES || 330) * 60000;

const shifted = (date) => new Date(date.getTime() + offsetMs());

export const localDateKey = (date = new Date()) => shifted(date).toISOString().slice(0, 10);

export const localHour = (date = new Date()) => shifted(date).getUTCHours();

export const startOfLocalDay = (date = new Date()) =>
    new Date(Date.parse(`${localDateKey(date)}T00:00:00Z`) - offsetMs());

/** First and last moment of a calendar day, today by default. */
export const wholeDay = (date = new Date()) => {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return [start, end];
};
