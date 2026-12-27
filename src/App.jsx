import { useAuth } from './context/AuthContext';
import BrandMark from './components/BrandMark';
import Login from './components/Login';
import AppShell from './components/AppShell';

export default function App() {
  const { isAuthed, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-obs-bg">
        <BrandMark className="text-2xl" />
      </div>
    );
  }

  return isAuthed ? <AppShell /> : <Login />;
}
