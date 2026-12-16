import type { Status } from './status'
import styles from './StatusBanner.module.css'
import { StatusIcon } from './StatusIcon'
import { STATUS } from './text'

/**
 * Says what is happening in one sentence. Screen readers read it out when it changes, so keep it on
 * the page all the time and change the status, not the banner.
 */
export function StatusBanner({ status }: { readonly status: Status }) {
  return (
    <div
      role="status"
      aria-live="assertive"
      aria-atomic="true"
      className={styles.banner}
      data-level={status.level}
    >
      <StatusIcon level={status.level} />
      <p>
        <strong className={styles.level}>{STATUS.level[status.level]}.</strong> {status.message}
      </p>
    </div>
  )
}
