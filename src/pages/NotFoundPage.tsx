import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-sm px-4 py-24 text-center">
      <p className="amount text-sm font-semibold text-accent-strong">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Page not found</h1>
      <Link to="/" className="mt-6 inline-block text-sm font-medium text-accent-strong underline underline-offset-4">
        Go home
      </Link>
    </div>
  )
}
