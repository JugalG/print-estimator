import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthGate, FullLoader } from './components/AuthGate'
import { Layout } from './components/Layout'
import { AppDataProvider } from './data/AppData'
import { LocalStore, SupabaseStore } from './lib/store'
import { supabase } from './lib/supabase'
import { EstimatePage } from './pages/EstimatePage'
import { EstimatesPage } from './pages/EstimatesPage'
import { HomePage } from './pages/HomePage'
import { RateBookPage } from './pages/RateBookPage'
import { SettingsPage } from './pages/SettingsPage'
import { TemplatesPage } from './pages/TemplatesPage'

const store = supabase ? new SupabaseStore(supabase) : new LocalStore()

export default function App() {
  return (
    <AuthGate>
      {(signOut) => (
        <AppDataProvider store={store} loading={<FullLoader />}>
          <Layout signOut={signOut}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/estimates" element={<EstimatesPage />} />
              <Route path="/estimates/:id" element={<EstimatePage />} />
              <Route path="/rates" element={<RateBookPage />} />
              <Route path="/templates" element={<TemplatesPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </AppDataProvider>
      )}
    </AuthGate>
  )
}
