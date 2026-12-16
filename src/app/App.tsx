import { Suspense } from 'react'
import { Link } from 'react-router'
import { AppRoutes } from './routes'

export function App() {
  return (
    <>
      <header>
        <Link to="/">Reactor Explorer</Link>
      </header>
      <main>
        <Suspense fallback={<p>Loading...</p>}>
          <AppRoutes />
        </Suspense>
      </main>
    </>
  )
}
