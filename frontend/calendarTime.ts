import { localDate, type Lesson } from './model'

export function move(date: string, days: number) {
  const next = new Date(date + 'T12:00')
  next.setDate(next.getDate() + days)
  return localDate(next)
}
export function startWeek(date: string) {
  return move(date, -(new Date(date + 'T12:00').getDay() + 6) % 7)
}
export function shortDate(
  date: string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' },
) {
  return new Date(date.length === 10 ? date + 'T12:00' : date).toLocaleDateString('fr-FR', opts)
}
export const clock = (lesson: Lesson) => lesson.start.slice(11, 16) + ' – ' + lesson.end.slice(11, 16)
export function duration(minutes: number) {
  const m = Math.round(minutes)
  return m < 60
    ? m + ' min'
    : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '')
}
export const minutes = (lesson: Lesson) => (Date.parse(lesson.end) - Date.parse(lesson.start)) / 60000
export function byDay(lessons: Lesson[]) {
  const days = new Map<string, Lesson[]>()
  for (const item of [...lessons].sort((a, b) => a.start.localeCompare(b.start))) {
    const day = item.start.slice(0, 10)
    if (!days.has(day)) days.set(day, [])
    days.get(day)!.push(item)
  }
  return days
}
export function slots(lessons: Lesson[]) {
  let end = '',
    total = 0
  const gaps: Record<string, { start: string; end: string; duration: number }> = {}
  const overlap = new Set<string>()
  for (const l of [...lessons].sort((a, b) => a.start.localeCompare(b.start))) {
    if (l.cancelled) continue
    if (end && l.start > end && end.slice(0, 10) === l.start.slice(0, 10)) {
      gaps[l.id] = {
        start: end.slice(11),
        end: l.start.slice(11),
        duration: (Date.parse(l.start) - Date.parse(end)) / 60000,
      }
    }
    if (end > l.start) overlap.add(l.id)
    if (end < l.end) {
      total += (Date.parse(l.end) - Date.parse(end > l.start ? end : l.start)) / 60000
      end = l.end
    }
  }
  return { total, gaps, overlap }
}
export const dayOffset = (iso: string) => Number(iso.slice(11, 13)) + Number(iso.slice(14, 16)) / 60

/** Assign non-overlapping lanes within each connected group of lessons. */
export function lanes(day: Lesson[]) {
  const result: { lesson: Lesson; lane: number; width: number }[] = []
  let ends: string[] = [],
    group = 0
  for (const lesson of day) {
    if (ends.every((e) => e <= lesson.start)) {
      group = result.length
      ends = []
    }
    const available = ends.findIndex((e) => e <= lesson.start)
    const lane = available === -1 ? ends.length : available
    ends[lane] = lesson.end
    result.push({ lesson, lane, width: ends.length })
    if (available === -1) for (let i = group; i < result.length; i++) result[i].width = ends.length
  }
  return result
}
