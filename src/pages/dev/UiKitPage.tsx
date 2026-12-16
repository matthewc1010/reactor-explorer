import { TextPage } from '../../ui/TextPage'
import { SITE_PAGES } from '../../ui/text'

/** Placeholder until step 1.2. */
export function UiKitPage() {
  const { title, text } = SITE_PAGES.uiKit
  return <TextPage title={title} intro={<p>{text}</p>} />
}
