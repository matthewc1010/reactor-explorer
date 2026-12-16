import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useMatch } from 'react-router'
import { FAMILIES, PAGES, findPage, getReactorMeta } from '../data/catalog'
import { accentStyle } from '../ui/accent'
import { NAV } from '../ui/text'
import styles from './ReactorSelector.module.css'

/** Every reactor page, grouped by family. A strip on desktop, and a button that opens a list on phones. */
export function ReactorSelector() {
  const location = useLocation()
  const current = findPage(useMatch('/reactor/:pageId')?.params.pageId)
  // The list is open for one address only, so any page change closes it.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === location.key
  const listId = useId()
  const navRef = useRef<HTMLElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const closeFromOutside = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenAt(null)
    }
    document.addEventListener('pointerdown', closeFromOutside)
    return () => document.removeEventListener('pointerdown', closeFromOutside)
  }, [open])

  // On desktop the button is hidden, so focus stays where it is.
  const close = () => {
    setOpenAt(null)
    buttonRef.current?.focus()
  }

  return (
    <nav
      ref={navRef}
      aria-label={NAV.reactors}
      className={styles.selector}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') close()
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpenAt(null)
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        style={current && accentStyle(getReactorMeta(current.reactorIds[0]).coolant)}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpenAt(open ? null : location.key)}
      >
        <span className="visually-hidden">
          {NAV.chooseReactor} {current && NAV.currentReactor}{' '}
        </span>
        <span className={styles.buttonText}>{current?.shortName ?? NAV.reactors}</span>
        <svg viewBox="0 0 12 12" aria-hidden="true" className={styles.chevron}>
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>

      <div id={listId} className={styles.families} data-open={open}>
        {FAMILIES.map((family) => (
          <section
            key={family.id}
            className={styles.family}
            data-current={current?.family === family.id}
            aria-labelledby={`${listId}-${family.id}`}
          >
            <p id={`${listId}-${family.id}`} className={styles.familyName}>
              {family.name}
            </p>
            <ul className={styles.pages}>
              {PAGES.filter((page) => page.family === family.id).map((page) => (
                <li key={page.id}>
                  <Link
                    to={`/reactor/${page.id}`}
                    className={styles.page}
                    aria-current={page === current ? 'page' : undefined}
                    style={accentStyle(getReactorMeta(page.reactorIds[0]).coolant)}
                    onClick={close}
                  >
                    <span className={styles.shortName}>{page.shortName}</span>{' '}
                    <span className={styles.fullName}>{page.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}
