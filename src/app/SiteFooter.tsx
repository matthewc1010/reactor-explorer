import { Link } from 'react-router'
import { NAV, SITE } from '../ui/text'
import styles from './SiteFooter.module.css'

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p>{SITE.disclaimer}</p>
      <nav aria-label={NAV.moreLinks} className={styles.links}>
        <Link to="/">{NAV.home}</Link>
        <Link to="/basics">{NAV.basics}</Link>
        <Link to="/glossary">{NAV.glossary}</Link>
      </nav>
    </footer>
  )
}
