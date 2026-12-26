import { Suspense, useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { useSimulation } from '../store/simulation'
import { NAV, SITE } from '../ui/text'
import '../ui/styles/base.css'
import styles from './App.module.css'
import { AppRoutes } from './routes'
import { SiteFooter } from './SiteFooter'
import { applyStartView, isDesktopScreen } from './startView'
import { TopBar } from './TopBar'

// Once, when the site starts and before the first render, so the first 3D scene already uses it.
applyStartView(useSimulation, isDesktopScreen())

export function App() {
  const mainRef = useRef<HTMLElement>(null)
  const announcerRef = useRef<HTMLDivElement>(null)
  useNewPage(mainRef, announcerRef)

  return (
    <div className={styles.app}>
      <button type="button" className={styles.skip} onClick={() => mainRef.current?.focus()}>
        {NAV.skip}
      </button>
      <TopBar />
      <main ref={mainRef} tabIndex={-1} className={styles.main}>
        <Suspense fallback={<p className={styles.loading}>{SITE.loading}</p>}>
          <AppRoutes />
        </Suspense>
      </main>
      <SiteFooter />
      <div ref={announcerRef} role="status" className="visually-hidden" />
    </div>
  )
}

/** The browser does none of this for a page change inside the app: scroll, focus and announcement. */
function useNewPage(
  mainRef: React.RefObject<HTMLElement | null>,
  announcerRef: React.RefObject<HTMLDivElement | null>,
) {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const shownPath = useRef(pathname)

  useEffect(() => {
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    // Back and forward keep the scroll position that the browser restores.
    if (navigationType !== 'POP') window.scrollTo(0, 0)
    // Focus stays in the top bar, so people can step through the reactors. From anywhere else, such as
    // the footer or a link that is now gone, it moves to the new content.
    if (!document.activeElement?.closest('header')) mainRef.current?.focus({ preventScroll: true })
    // Pages set the title in their own effect, which runs before this one.
    if (announcerRef.current) announcerRef.current.textContent = document.title
  }, [pathname, navigationType, mainRef, announcerRef])
}
