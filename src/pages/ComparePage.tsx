import { TextPage } from '../ui/TextPage'
import { SITE_PAGES } from '../ui/text'

/** Placeholder until Phase 6. */
export function ComparePage() {
  const { title, text } = SITE_PAGES.compare
  return <TextPage title={title} intro={<p>{text}</p>} />
}
