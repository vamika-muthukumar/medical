import { useState } from 'react';
import { useAuth } from './contexts/AuthContext';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { FarmerDashboard } from './pages/FarmerDashboard';
import { BuyerMarketplace } from './pages/BuyerMarketplace';
import { Orders } from './pages/Orders';
import { Analytics } from './pages/Analytics';

type View = 'login' | 'register' | 'dashboard' | 'orders' | 'analytics';

function App() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>('login');

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-green-100 flex items-center justify-center">
        <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  if (!user) {
    return view === 'login' ? (
      <Login onSwitchToRegister={() => setView('register')} />
    ) : (
      <Register onSwitchToLogin={() => setView('login')} />
    );
  }

  if (view === 'orders') {
    return <Orders onBack={() => setView('dashboard')} />;
  }

  if (view === 'analytics' && user.role === 'farmer') {
    return <Analytics onBack={() => setView('dashboard')} />;
  }

  if (user.role === 'farmer') {
    return (
      <FarmerDashboard
        onNavigateToOrders={() => setView('orders')}
        onNavigateToAnalytics={() => setView('analytics')}
      />
    );
  }

  return <BuyerMarketplace onNavigateToOrders={() => setView('orders')} />;
}

export default App;
