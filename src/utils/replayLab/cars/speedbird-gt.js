// Speedbird GT (01_race_car): the Speedbird, its tail panel red: one big brake light across the tail.
import { SPEEDBIRD } from './speedbird.js'

const isTailPanel = part => part.shade === 'dark' && part.box?.[0] < 0

export const SPEEDBIRD_GT = {
  ...SPEEDBIRD,
  parts: SPEEDBIRD.parts.map(part => (isTailPanel(part) ? { ...part, shade: 'tailLight' } : part)),
}
