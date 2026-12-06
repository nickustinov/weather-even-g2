// Turns a forecast into the widget's response: display-ready text for every
// container in the layout plus its images. The Even app only looks
// fields up and binds them, so all wording, units and fitting happen here.

import { pxTruncate, getTextWidth } from '@evenrealities/pretext'
import { dayAndDate, displayTime, pressureText, unitLabel, windLabel } from '../g2/format'
import { translator, type Locale, type Translator } from '../g2/i18n'
import type { PressureUnit, TempUnit, TimeUnit, WindUnit } from '../g2/state'
import { wmoDescription, wmoShort } from '../g2/wmo'
import { hoursAfterNow, nextSunEvent, todayRange, type Forecast } from './forecast'
import { encodeImage, encodeTiles, renderHeadline, renderStatIcons } from './headline'
import { fitWidth, HEADLINE_TILES, HOURS_ROWS, STAT_COLUMNS, type ImageName, type StatName, type TextName } from './layout'
import { HORIZON_HOURS, nextChange, precipChance, temperatureTurn, type NextChange } from './next-change'
import { temperature, windSpeed } from './units'

export type WidgetPrefs = {
  place: string; temp: TempUnit; wind: WindUnit; pressure: PressureUnit; time: TimeUnit; lang: Locale
}
export type WidgetText = Record<TextName, string>
export type WidgetPayload = WidgetText & Record<ImageName, string>

const SEPARATOR = '  ·  '
// Shown for a value the forecast does not have, such as the next sunset
// during polar day.
const UNKNOWN = '–'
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
  const today = todayRange(f)
  const range = `↑ ${deg(today.max)}    ↓ ${deg(today.min)}`
  const feels = tr.t('widget.feels', { value: temperature(f.now.feels, p.temp) })
  const upcoming = hoursAfterNow(f)
  const rows = upcoming.slice(0, HOURS_ROWS)
  const wind = `${windSpeed(f.now.windKmh, p.wind)} ${unitLabel(tr, p.wind)} ${windLabel(tr, f.now.windDir)}`
  const change = nextChange(f.now.code, upcoming)
  const next = outlook(tr, change, p.time)

  // On a dry day the card's outlook names the warmest or coldest hour ahead.
  let cardOutlook = next
  if (change.kind === 'dry') {
    const turn = temperatureTurn(f.now.temp, upcoming.slice(0, HORIZON_HOURS))
    cardOutlook = tr.t('widget.dry_short') + SEPARATOR
      + tr.t(`widget.${turn.kind}`, { temp: deg(turn.temp), time: displayTime(tr, p.time, turn.time) })
  }

  const sun = nextSunEvent(f)
  const uvMax = f.days.find(d => d.date === f.now.time.slice(0, 10))?.uvMax ?? null
  const stats: Record<StatName, string> = {
    wind,
    sun: sun ? `${tr.t(`glasses.stat_${sun.kind}`)} ${displayTime(tr, p.time, sun.time, true)}` : UNKNOWN,
    // Whole hPa before converting, as the app does.
    pressure: pressureText(tr, p.pressure, Math.round(f.now.pressureHpa)),
    rain: `${precipChance(f)}%`,
    uv: uvMax === null ? UNKNOWN : `${tr.t('glasses.stat_uv')} ${Math.round(uvMax)}`,
    humidity: `${Math.round(f.now.humidity)}%`,
  }
  const summary = [`↑ ${deg(today.max)}  ↓ ${deg(today.min)}`, feels]

  return {
    header: header(place, [condition], fitWidth('header')),
    summary: summary.map(line => pxTruncate(line, fitWidth('summary'))).join('\n'),
    ...Object.fromEntries(STAT_COLUMNS.map(c => [c.text, c.rows.map(name => pxTruncate(stats[name], c.width)).join('\n')])) as
      Record<(typeof STAT_COLUMNS)[number]['text'], string>,
    outlook: pxTruncate(cardOutlook, fitWidth('outlook')),
    headerFull: header(place, [dayAndDate(tr, weekday, day), condition], fitWidth('headerFull')),
    range,
    detail: pxTruncate(feels + SEPARATOR + wind, fitWidth('detail')),
    next,
    times: rows.map(h => displayTime(tr, p.time, h.time.slice(11, 16), true)).join('\n'),
    temps: rows.map(h => deg(h.temp)).join('\n'),
    precip: rows.map(h => `${h.precipProb}%`).join('\n'),
    conds: rows.map(h => pxTruncate(lower(wmoShort(tr, h.code)), fitWidth('conds'))).join('\n'),
  }
}

export async function widgetPayload(f: Forecast, p: WidgetPrefs): Promise<WidgetPayload> {
  const headline = renderHeadline(temperature(f.now.temp, p.temp), f.now.code, f.now.isDay)
  const [tiles, icons] = await Promise.all([
    encodeTiles(headline),
    Promise.all(STAT_COLUMNS.map(c => encodeImage(renderStatIcons(c.rows)))),
  ])
  const images = [
    ...HEADLINE_TILES.map(({ name }, i) => [name, tiles[i]]),
    ...STAT_COLUMNS.map((c, i) => [c.icons, icons[i]]),
  ]
  return { ...widgetText(f, p), ...Object.fromEntries(images) as Record<ImageName, string> }
}
