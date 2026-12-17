import { useParams, useSearchParams } from 'react-router'
import { useSimulationLoop } from '../app/useSimulationLoop'
import { findPage, getReactorMeta } from '../data/catalog'
import { REACTOR_DATA } from '../data/reactors'
import type { PageMeta } from '../data/types'
import { accentStyle } from '../ui/accent'
import { CanvasPlaceholder } from '../ui/CanvasPlaceholder'
import { PlanList } from '../ui/PlanList'
import { ReactorHeading } from '../ui/ReactorHeading'
import { ReactorLayout } from '../ui/ReactorLayout'
import { REACTOR_PAGE, SITE, buildPhase } from '../ui/text'
import { usePageTitle } from '../ui/usePageTitle'
import { VariantSwitch } from '../ui/VariantSwitch'
import { LiveControls, LiveScramButton } from './LiveControls'
import { NotFoundPage } from './NotFoundPage'
import styles from './ReactorPage.module.css'

export function ReactorPage() {
  const { pageId } = useParams()
  const page = findPage(pageId)
  return page ? <KnownReactorPage page={page} /> : <NotFoundPage />
}

function KnownReactorPage({ page }: { readonly page: PageMeta }) {
  // The variant is in the address, so a link can point to it: /reactor/floating?variant=floating-lfr
  const [searchParams, setSearchParams] = useSearchParams()
  const variant = searchParams.get('variant')
  const reactorId = page.reactorIds.find((id) => id === variant) ?? page.reactorIds[0]
  const reactor = getReactorMeta(reactorId)
  // Only a reactor with data runs a simulation. The others show what is coming.
  const data = REACTOR_DATA[reactorId]
  useSimulationLoop(data)
  const hasVariants = page.reactorIds.length > 1
  const phase = buildPhase(page)
  usePageTitle(hasVariants ? `${page.name}, ${reactor.shortName}` : page.name)

  return (
    <div style={accentStyle(reactor.coolant)}>
      <ReactorLayout
        heading={
          <ReactorHeading title={page.name} reactor={reactor}>
            {hasVariants && (
              <VariantSwitch
                label={REACTOR_PAGE.variant}
                variants={page.reactorIds}
                value={reactorId}
                onChange={(id) => setSearchParams({ variant: id }, { replace: true })}
              />
            )}
          </ReactorHeading>
        }
        canvas={<CanvasPlaceholder text={REACTOR_PAGE.canvasSoon(phase)} />}
        controlsTitle={REACTOR_PAGE.controls}
        controlsAction={data && <LiveScramButton />}
        controls={
          <div className={styles.controls}>
            {data ? (
              <LiveControls key={reactorId} data={data} />
            ) : (
              <>
                <p className={styles.soon}>{REACTOR_PAGE.controlsSoon(phase)}</p>
                <PlanList items={REACTOR_PAGE.controlsPlan} />
              </>
            )}
            <p className={styles.disclaimer}>{SITE.disclaimer}</p>
          </div>
        }
        explainer={
          <section className={styles.explainer}>
            <h2>{REACTOR_PAGE.explainer}</h2>
            <div className={styles.explainerBody}>
              <p className={styles.sentence}>{reactor.tagline}</p>
              <p className={styles.soon}>{REACTOR_PAGE.explainerSoon(phase)}</p>
              <PlanList items={REACTOR_PAGE.explainerPlan} wide />
            </div>
          </section>
        }
      />
    </div>
  )
}
