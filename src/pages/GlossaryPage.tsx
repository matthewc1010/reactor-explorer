import { TextPage } from '../ui/TextPage'
import { SITE_PAGES } from '../ui/text'

/** Placeholder until Phase 6. */
export function GlossaryPage() {
  const { title, text } = SITE_PAGES.glossary
  return <TextPage title={title} intro={<p>{text}</p>} />
}
