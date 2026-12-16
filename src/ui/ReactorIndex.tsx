import { Link } from 'react-router'
import { FAMILIES, PAGES, getReactorMeta } from '../data/catalog'
import type { PageMeta } from '../data/types'
import { accentStyle } from './accent'
import styles from './ReactorIndex.module.css'

/** A list with a link to every reactor page. */
export function ReactorIndex() {
  return (
    <div className={styles.index}>
      {FAMILIES.map((family) => (
        <section key={family.id}>
          <h2 className={styles.family}>{family.name}</h2>
          <ul>
            {PAGES.filter((page) => page.family === family.id).map((page) => (
              <Entry key={page.id} page={page} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Entry({ page }: { readonly page: PageMeta }) {
  const reactors = page.reactorIds.map(getReactorMeta)
  return (
    <li>
      <Link
        to={`/reactor/${page.id}`}
        className={styles.entry}
        style={accentStyle(reactors[0]!.coolant)}
      >
        <span className={styles.name}>{page.name}</span>
        <span className={styles.shortName}>{page.shortName}</span>
        <span className={styles.tagline}>{reactors.map(({ tagline }) => tagline).join(' ')}</span>
      </Link>
    </li>
  )
}
