import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MedicineCatalogue from './MedicineCatalogue';
import PosBilling from './PosBilling';
import DashboardOverview from './DashboardOverview';

export default function Dashboard() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user'));
  const [activeTab, setActiveTab] = useState('dashboard');

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans">
      <aside className="w-64 bg-emerald-800 text-white p-6 relative">
        <h2 className="text-xl font-bold mb-6">Smart Pharmacy</h2>

        <div className="mb-8 border-b border-emerald-700 pb-4">
          <p className="text-sm text-emerald-200">Logged in as:</p>
          <p className="font-semibold">{user?.fullName}</p>
          <p className="text-[10px] font-bold tracking-wider uppercase bg-emerald-900 inline-block px-2 py-1 rounded mt-2">
            {user?.role}
          </p>
        </div>

        <nav className="space-y-2 text-sm">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full text-left px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'dashboard'
                ? 'bg-emerald-700 text-white'
                : 'hover:bg-emerald-700 text-emerald-100'
            }`}
          >
            Dashboard
          </button>

          {user?.role === 'OWNER' && (
            <button
              onClick={() => setActiveTab('catalogue')}
              className={`w-full text-left px-4 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'catalogue'
                  ? 'bg-emerald-700 text-white'
                  : 'hover:bg-emerald-700 text-emerald-100'
              }`}
            >
              Medicine Catalogue
            </button>
          )}

          <button
            onClick={() => setActiveTab('pos')}
            className={`w-full text-left px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'pos'
                ? 'bg-emerald-700 text-white'
                : 'hover:bg-emerald-700 text-emerald-100'
            }`}
          >
            POS Billing
          </button>
        </nav>

        <button
          onClick={handleLogout}
          className="absolute bottom-6 left-6 right-6 px-4 py-2 bg-emerald-900 rounded-lg text-emerald-200 hover:text-white text-sm font-semibold transition-colors"
        >
          Log Out
        </button>
      </aside>

      <main className="flex-1 p-8">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-slate-800">
            {activeTab === 'dashboard' && 'Pharmacy Overview'}
            {activeTab === 'catalogue' && 'Medicine Inventory'}
            {activeTab === 'pos' && 'Point of Sale'}
          </h1>
        </header>

        {activeTab === 'dashboard' && (
          <DashboardOverview onNavigate={setActiveTab} userRole={user?.role} />
        )}

        {activeTab === 'catalogue' && <MedicineCatalogue />}

        {activeTab === 'pos' && <PosBilling />}
      </main>
    </div>
  );
}