import { lazy } from 'react'
import { Route, Routes } from 'react-router'
import { HomePage } from '../pages/HomePage'
import { NotFoundPage } from '../pages/NotFoundPage'

// Every page except home loads on demand, so three.js does not slow the first visit.
const ReactorPage = lazy(async () => ({
  default: (await import('../pages/ReactorPage')).ReactorPage,
}))
const ComparePage = lazy(async () => ({
  default: (await import('../pages/ComparePage')).ComparePage,
}))
const BasicsPage = lazy(async () => ({ default: (await import('../pages/BasicsPage')).BasicsPage }))
const GlossaryPage = lazy(async () => ({
  default: (await import('../pages/GlossaryPage')).GlossaryPage,
}))
const UiKitPage = lazy(async () => ({
  default: (await import('../pages/dev/UiKitPage')).UiKitPage,
}))
const KitPage = lazy(async () => ({ default: (await import('../scenes/dev/KitPage')).KitPage }))

/** The route table. Only the orchestrator edits this file. It must render inside a Suspense boundary. */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/reactor/:pageId" element={<ReactorPage />} />
      <Route path="/compare" element={<ComparePage />} />
      <Route path="/basics" element={<BasicsPage />} />
      <Route path="/glossary" element={<GlossaryPage />} />
      <Route path="/dev/ui" element={<UiKitPage />} />
      <Route path="/dev/kit" element={<KitPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
