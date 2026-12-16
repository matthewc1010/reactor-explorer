import { useEffect } from 'react'
import { SITE } from './text'

/** Sets the browser tab title while a page is open. Call it without a title for the home page. */
export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE.name}` : SITE.name
    return () => {
      document.title = SITE.name
    }
  }, [title])
}
