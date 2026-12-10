import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { PublicLayout } from './components/layout/PublicLayout'
import { AppLayout } from './components/layout/AppLayout'
import { FullPageSpinner } from './components/ui/Spinner'

const LandingPage = lazy(() => import('./pages/LandingPage'))
const SignInPage = lazy(() => import('./pages/SignInPage'))
const JoinPage = lazy(() => import('./pages/JoinPage'))
const ContributePage = lazy(() => import('./pages/ContributePage'))
const GuestReceiptPage = lazy(() => import('./pages/GuestReceiptPage'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const HomePage = lazy(() => import('./pages/HomePage'))
const GroupsPage = lazy(() => import('./pages/GroupsPage'))
const CreateGroupPage = lazy(() => import('./pages/CreateGroupPage'))
const GroupDetailPage = lazy(() => import('./pages/GroupDetailPage'))
const PayPage = lazy(() => import('./pages/PayPage'))
const ReviewQueuePage = lazy(() => import('./pages/ReviewQueuePage'))
const GroupSettingsPage = lazy(() => import('./pages/GroupSettingsPage'))
const ConfirmPage = lazy(() => import('./pages/ConfirmPage'))
const DisputePage = lazy(() => import('./pages/DisputePage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

export default function App() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        {/* Public: no account needed */}
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="sign-in" element={<SignInPage />} />
          <Route path="j/:code" element={<JoinPage />} />
          <Route path="c/:code" element={<ContributePage />} />
          <Route path="r/:token" element={<GuestReceiptPage />} />
        </Route>

        {/* Signed in */}
        <Route element={<RequireAuth />}>
          <Route path="onboarding" element={<OnboardingPage />} />
          <Route element={<AppLayout />}>
            <Route path="home" element={<HomePage />} />
            <Route path="groups" element={<GroupsPage />} />
            <Route path="groups/new" element={<CreateGroupPage />} />
            <Route path="groups/:groupId" element={<GroupDetailPage />} />
            <Route path="groups/:groupId/pay" element={<PayPage />} />
            <Route path="groups/:groupId/review" element={<ReviewQueuePage />} />
            <Route path="groups/:groupId/settings" element={<GroupSettingsPage />} />
            <Route path="transactions/:transactionId/confirm" element={<ConfirmPage />} />
            <Route path="transactions/:transactionId/dispute" element={<DisputePage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}
