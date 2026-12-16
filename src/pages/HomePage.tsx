import { ReactorIndex } from '../ui/ReactorIndex'
import { TextPage } from '../ui/TextPage'
import { HOME } from '../ui/text'

/** Placeholder until step 6.1. */
export function HomePage() {
  return (
    <TextPage
      title={HOME.title}
      tabTitle={null}
      intro={
        <>
          <p>{HOME.intro}</p>
          <p>{HOME.status}</p>
        </>
      }
    >
      <ReactorIndex />
    </TextPage>
  )
}
