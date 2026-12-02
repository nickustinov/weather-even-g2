// The glasses' contextual menu: a jump list of the user's screens, so any
// screen is one tap away instead of up to nine swipes.
//
// Also owns the effective screen list (user order, enabled only), which
// the swipe navigation in renderer.ts walks as well.

import { MenuContainerProperty, MenuItemProperty } from '@evenrealities/even_hub_sdk'
import { getScreenPrefs } from './api'
import { t } from './i18n'
import { SCREENS, state, type Screen } from './state'

// Effective screen list = user-ordered, only the enabled ones. Always
// includes at least one entry (we enforce that on save) so navigation never
// hits an empty array.
export function effectiveScreens(): Screen[] {
  const enabled = getScreenPrefs().filter(p => p.enabled).map(p => p.id)
  return enabled.length > 0 ? enabled : ['today']
}

// Each screen keeps a fixed id (never its menu position), because the click
// event only carries the id and the list changes with the current screen and
// the user's prefs. Zero is reserved by the SDK.
function menuItemID(screen: Screen): number {
  return SCREENS.indexOf(screen) + 1
}

export function screenForMenuItem(itemID: number | undefined): Screen | undefined {
  return SCREENS.find((screen) => menuItemID(screen) === itemID)
}

// Every screen except the one showing; with all ten enabled that is nine,
// under the firmware's limit of ten. Labels reuse the phone settings' screen
// names, which all fit the 32-byte limit in every locale.
export function screenMenu(): MenuContainerProperty {
  return new MenuContainerProperty({
    menuItems: effectiveScreens()
      .filter((screen) => screen !== state.screen)
      .map((screen) => new MenuItemProperty({ itemID: menuItemID(screen), itemName: t(`screen_label.${screen}`) })),
  })
}
