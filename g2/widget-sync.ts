// Keeps the settings the Dashboard widget reads (widget/config.ts) in step
// with the app's: the widget's city, units and language. The Even app reads
// them when it next refreshes the widget, so nothing here talks to the widget
// directly.

import { appendEventLog } from '../_shared/log'
import { CONFIG_FIELDS, CONFIG_NAMES } from '../widget/config'
import {
  getUnitPrefs, getWidgetCity,
  onCitiesChanged, onLocaleChanged, onSettingsLoaded, onUnitPrefsChanged, onWidgetCityChanged,
} from './api'
import { getLocale } from './i18n'
import { getBridge } from './state'
import { widgetConfig } from './widget-config'

// Values saved this session, by storage key, so the many city and settings
// events do not rewrite settings that have not changed.
const saved = new Map<string, string>()
let pending: Promise<void> = Promise.resolve()

async function save(): Promise<void> {
  const b = getBridge()
  if (!b) return
  const config = widgetConfig(getWidgetCity(), getUnitPrefs(), getLocale())
  for (const name of CONFIG_NAMES) {
    const { key } = CONFIG_FIELDS[name]
    const value = config[name]
    if (saved.get(key) === value) continue
    if (await b.setLocalStorage(key, value)) saved.set(key, value)
    else appendEventLog(`Widget: could not save ${key}`)
  }
}

// One save at a time, so a burst of events cannot interleave writes.
function sync(): void {
  pending = pending
    .then(save)
    .catch(err => appendEventLog(`Widget: save failed: ${err instanceof Error ? err.message : String(err)}`))
}

let started = false

// Call before loadSettings so the first save follows the loaded settings. The
// listeners live as long as the page, so a re-initialised app keeps them.
export function startWidgetSync(): void {
  if (started) return
  started = true
  for (const subscribe of [onSettingsLoaded, onCitiesChanged, onUnitPrefsChanged, onLocaleChanged, onWidgetCityChanged]) {
    subscribe(sync)
  }
}
