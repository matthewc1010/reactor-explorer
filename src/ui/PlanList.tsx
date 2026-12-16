import styles from './PlanList.module.css'

interface PlanListProps {
  readonly items: readonly { readonly title: string; readonly text: string }[]
  /** Two columns on desktop, for wide areas. */
  readonly wide?: boolean
}

/** What a placeholder area will hold. Goes away when the real content lands. */
export function PlanList({ items, wide = false }: PlanListProps) {
  return (
    <ul className={wide ? styles.columns : undefined}>
      {items.map((item) => (
        <li key={item.title} className={styles.item}>
          <h3>{item.title}</h3>
          <p className={styles.text}>{item.text}</p>
        </li>
      ))}
    </ul>
  )
}
