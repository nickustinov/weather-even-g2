// Turns a forecast into the widget's response: display-ready text for every
// container in the layout plus the headline tiles. The Even app only looks
// fields up and binds them, so all wording, units and fitting happen here.

import { pxTruncate, getTextWidth } from '@evenrealities/pretext'
import { dayAndDate, displayTime, unitLabel, windLabel } from '../g2/format'
import { translator, type Locale, type Translator } from '../g2/i18n'
import type { TempUnit, TimeUnit, WindUnit } from '../g2/state'
import { wmoDescription, wmoShort } from '../g2/wmo'
import { hoursAfterNow, todayRange, type Forecast } from './forecast'
import { headlineImages } from './headline'
import { fitWidth, HOURS_ROWS, IMAGE_NAMES, type ImageName, type TextName } from './layout'
import { nextChange, type NextChange } from './next-change'
import { temperature, windSpeed } from './units'

export type WidgetPrefs = { place: string; temp: TempUnit; wind: WindUnit; time: TimeUnit; lang: Locale }
export type WidgetText = Record<TextName, string>
export type WidgetPayload = WidgetText & Record<ImageName, string>

const SEPARATOR = '  ·  '
// Below this a truncated place name is little more than "...", so it is dropped.
const MIN_PLACE_PX = 40

// Joins the header parts, shortening the place (the first part) so the rest
// stays whole on one line.
function header(place: string, rest: string[], width: number): string {
  const tail = rest.join(SEPARATOR)
  if (!place) return pxTruncate(tail, width)
  const room = width - getTextWidth(SEPARATOR + tail)
  if (room < MIN_PLACE_PX) return pxTruncate(tail, width)
  return pxTruncate(place, room) + SEPARATOR + tail
}

function outlook(tr: Translator, change: NextChange, time: TimeUnit): string {
  switch (change.kind) {
    case 'stops': return tr.t(`widget.${change.precip}_stops`, { time: displayTime(tr, time, change.time) })
    case 'starts': return tr.t(`widget.${change.precip}_from`, { time: displayTime(tr, time, change.time) })
    case 'continues': return tr.t(`widget.${change.precip}_ongoing`, { hours: change.hours })
    case 'dry': return tr.t('widget.dry', { hours: change.hours })
  }
}

function weekdayOf(isoDate: string): { weekday: number; day: number } {
  const [y, m, d] = isoDate.split('-').map(Number)
  return { weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), day: d }
}

export function widgetText(f: Forecast, p: WidgetPrefs): WidgetText {
  const tr = translator(p.lang)
  const lower = (s: string) => s.toLocaleLowerCase(p.lang)
  const deg = (celsius: number) => `${temperature(celsius, p.temp)}°`

  const place = lower(p.place.trim())
  const condition = lower(wmoDescription(tr, f.now.code))
  const { weekday, day } = weekdayOf(f.now.time.slice(0, 10))
  const range = todayRange(f)
  const upcoming = hoursAfterNow(f)
  const rows = upcoming.slice(0, HOURS_ROWS)
  const wind = `${windSpeed(f.now.windKmh, p.wind)} ${unitLabel(tr, p.wind)} ${windLabel(tr, f.now.windDir)}`

  return {
    header: header(place, [condition], fitWidth('header')),
    headerFull: header(place, [dayAndDate(tr, weekday, day), condition], fitWidth('headerFull')),
    range: `↑ ${deg(range.max)}    ↓ ${deg(range.min)}`,
    detail: pxTruncate(`${tr.t('widget.feels', { value: temperature(f.now.feels, p.temp) })}${SEPARATOR}${wind}`, fitWidth('detail')),
    next: outlook(tr, nextChange(f.now.code, upcoming), p.time),
    times: rows.map(h => displayTime(tr, p.time, h.time.slice(11, 16), true)).join('\n'),
    temps: rows.map(h => deg(h.temp)).join('\n'),
    precip: rows.map(h => `${h.precipProb}%`).join('\n'),
    conds: rows.map(h => pxTruncate(lower(wmoShort(tr, h.code)), fitWidth('conds'))).join('\n'),
  }
}

export async function widgetPayload(f: Forecast, p: WidgetPrefs): Promise<WidgetPayload> {
  const images = await headlineImages(temperature(f.now.temp, p.temp), f.now.code, f.now.isDay)
  const imageFields = Object.fromEntries(IMAGE_NAMES.map((name, i) => [name, images[i]])) as Record<ImageName, string>
  return { ...widgetText(f, p), ...imageFields }
}
