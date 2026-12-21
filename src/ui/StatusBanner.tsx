import type { Status, StatusLevel } from './status'
import styles from './StatusBanner.module.css'
import { StatusIcon } from './StatusIcon'
import { STATUS } from './text'

/**
 * A shutdown interrupts a screen reader, because it happens once and changes everything. Warnings,
 * amber and red, wait politely until it has finished its sentence. Each one is read once, when the
 * status changes, and the warnings clear slowly, so a value that hovers at a limit is not read again
 * and again.
 */
const URGENT: readonly StatusLevel[] = ['scram']

/**
 * Says what is happening in one sentence. Screen readers read it out when it changes, so keep it on
 * the page all the time and change the status, not the banner. The two live regions are always there,
 * because a region that arrives together with its text is often not read. A shutdown makes the banner
 * blink twice as it appears, unless the user asked for reduced motion.
 */
export function StatusBanner({ status }: { readonly status: Status }) {
  const urgent = URGENT.includes(status.level)
  const banner = (
    <div className={styles.banner} data-level={status.level}>
      <StatusIcon level={status.level} />
      <p>
        <strong className={styles.level}>{STATUS.level[status.level]}.</strong> {status.message}
      </p>
    </div>
  )
  return (
    <div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {!urgent && banner}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true">
        {urgent && banner}
      </div>
    </div>
  )
}
