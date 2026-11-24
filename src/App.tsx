import { Routes, Route } from 'react-router-dom'
import { AjoProvider } from './context/AjoContext'
import { ThemeProvider } from './context/ThemeContext'
import LandingPage from './pages/LandingPage'
import AuthPage from './pages/AuthPage'
import DashboardPage from './pages/DashboardPage'
import CircleLedgerPage from './pages/CircleLedgerPage'

function App() {
  return (
    <ThemeProvider>
      <AjoProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/circles/:id" element={<CircleLedgerPage />} />
        </Routes>
      </AjoProvider>
    </ThemeProvider>
  )
}

export default App