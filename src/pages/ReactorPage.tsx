import { useParams } from 'react-router'
import { findPage } from '../data/catalog'
import { NotFoundPage } from './NotFoundPage'

/** Placeholder. */
export function ReactorPage() {
  const { pageId } = useParams()
  const page = findPage(pageId)
  return page ? <h1>{page.name}</h1> : <NotFoundPage />
}
