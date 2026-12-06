import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ICON_MASKS_PATH, publicFiles, ROOT } from '../scripts/generate-widget'
import { iconMasksSource } from '../scripts/widget-icons'

const files = Object.entries(await publicFiles())

// The committed files must match what the code generates; run
// `npm run widget:generate` after changing the layout, manifest or icons.
describe('generated widget files', () => {
  it(`${ICON_MASKS_PATH} is up to date`, () => {
    expect(readFileSync(resolve(ROOT, ICON_MASKS_PATH), 'utf8')).toBe(iconMasksSource())
  })

  it.each(files)('%s is up to date', (path, content) => {
    const committed = readFileSync(resolve(ROOT, path))
    expect(Buffer.compare(committed, Buffer.from(content))).toBe(0)
  })
})
