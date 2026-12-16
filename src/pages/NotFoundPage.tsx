import { Link, useLocation } from 'react-router'
import { ReactorIndex } from '../ui/ReactorIndex'
import { TextPage } from '../ui/TextPage'
import { NOT_FOUND } from '../ui/text'

export function NotFoundPage() {
  const { pathname } = useLocation()
  return (
    <TextPage
      title={NOT_FOUND.title}
      intro={
        <>
          <p>
            {NOT_FOUND.text} <code>{pathname}</code>
          </p>
          <p>{NOT_FOUND.help}</p>
          <Link to="/">{NOT_FOUND.home}</Link>
        </>
      }
    >
      <ReactorIndex />
    </TextPage>
  )
}
