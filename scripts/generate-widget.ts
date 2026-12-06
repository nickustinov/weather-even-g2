// Writes the widget's generated files:
//   widget/icon-masks.generated.ts   icons for the backend's headline
//   public/widget/layout.json        from widget/layout.ts
//   public/widget/manifest.json      from widget/manifest.ts, with a rendered sample
//   public/widget/icon.png           24×24 status icon
// widget/generated.test.ts fails when any of them is out of date.
//
// Run with `npm run widget:generate`.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AlphaMask } from '../widget/alpha-mask'
import { buildLayout, INK } from '../widget/layout'
import { encodeInkPng } from '../widget/png'
import { iconMasksSource, renderIconMask } from './widget-icons'

const STATUS_ICON = 24

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export const ICON_MASKS_PATH = 'widget/icon-masks.generated.ts'

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

// Regular weight: the thin outline the headline uses vanishes at 24 px. Same
// ink and transparency as the headline, so it reads on light and dark screens.
export async function statusIconPng(): Promise<Uint8Array> {
  const icon = new AlphaMask(STATUS_ICON, STATUS_ICON)
  icon.drawMask(renderIconMask('cloud-sun', STATUS_ICON, 'regular'), STATUS_ICON, STATUS_ICON, 0, 0, 255)
  return encodeInkPng(STATUS_ICON, STATUS_ICON, INK, icon.data)
}

// The public files. Imports the manifest lazily so a run that has just
// rewritten the icon masks renders the sample with the new icons.
export async function publicFiles(): Promise<Record<string, string | Uint8Array>> {
  const { buildManifest, sampleResponse } = await import('../widget/manifest')
  return {
    'public/widget/layout.json': json(buildLayout()),
    'public/widget/manifest.json': json(buildManifest(await sampleResponse())),
    'public/widget/icon.png': await statusIconPng(),
  }
}

function write(path: string, content: string | Uint8Array): void {
  const full = resolve(ROOT, path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, content)
  console.log(`wrote ${path}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  write(ICON_MASKS_PATH, iconMasksSource())
  for (const [path, content] of Object.entries(await publicFiles())) write(path, content)
}
