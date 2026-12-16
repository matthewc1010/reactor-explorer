import styles from './CanvasPlaceholder.module.css'

/** Stands in for the 3D canvas. An idle dial, so nobody takes it for a model. */
export function CanvasPlaceholder({ text }: { readonly text: string }) {
  return (
    <div className={styles.placeholder}>
      <svg viewBox="-100 -100 200 200" aria-hidden="true" className={styles.dial}>
        <circle r="96" className={styles.ring} />
        <circle r="91" pathLength="360" className={styles.ticks} />
        <circle r="88" pathLength="360" className={styles.longTicks} />
        <circle r="58" className={styles.ring} />
      </svg>
      <p className={styles.text}>{text}</p>
    </div>
  )
}
