import { BrowserRouter, Link, Route, Routes } from 'react-router'
import { AuthProvider } from './lib/auth'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import Detail from './pages/Detail'
import Search from './pages/Search'
import Person from './pages/Person'
import Watchlist from './pages/Watchlist'
import Ranking from './pages/Ranking'
import Profile from './pages/Profile'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/Auth'

function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <p className="bg-gradient-to-r from-fuchsia-400 to-cyan-300 bg-clip-text text-8xl font-black text-transparent">404</p>
        <p className="mt-2 text-white/60">Questa pagina non esiste.</p>
        <Link to="/" className="mt-6 inline-block rounded-full bg-white/10 px-5 py-2.5 font-bold hover:bg-white/15">Torna alla home</Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="film/:id" element={<Detail type="movie" />} />
            <Route path="serie/:id" element={<Detail type="tv" />} />
            <Route path="persona/:id" element={<Person />} />
            <Route path="cerca" element={<Search />} />
            <Route path="accedi" element={<Login />} />
            <Route path="registrati" element={<Register />} />
            <Route path="password-dimenticata" element={<ForgotPassword />} />
            <Route path="reimposta-password" element={<ResetPassword />} />
            <Route path="profilo" element={<Profile />} />
            <Route path="watchlist" element={<Watchlist />} />
            <Route path="classifica" element={<Ranking />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
