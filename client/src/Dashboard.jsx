import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardOverview from './DashboardOverview';
import MedicineCatalogue from './MedicineCatalogue';
import PosBilling from './PosBilling';
import CustomerReturns from './CustomerReturns';
import OcrScanner from './OcrScanner';

export default function Dashboard() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user'));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [ocrPrefill, setOcrPrefill] = useState(null);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/');
  };

  const handleOcrPrefill = (extractedData) => {
    setOcrPrefill(extractedData);
    setActiveTab('catalogue');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans">
      <aside className="w-64 bg-emerald-800 text-white p-6 flex flex-col justify-between">
        <div>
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

            <button
              onClick={() => setActiveTab('returns')}
              className={`w-full text-left px-4 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'returns'
                  ? 'bg-emerald-700 text-white'
                  : 'hover:bg-emerald-700 text-emerald-100'
              }`}
            >
              Customer Returns
            </button>

            {user?.role === 'OWNER' && (
              <button
                onClick={() => setActiveTab('ocr')}
                className={`w-full text-left px-4 py-2 rounded-lg font-medium transition-colors flex items-center justify-between ${
                  activeTab === 'ocr'
                    ? 'bg-emerald-700 text-white'
                    : 'hover:bg-emerald-700 text-emerald-100'
                }`}
              >
                <span>Invoice AI Scanner</span>
                <span className="bg-amber-400 text-amber-900 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                  AI
                </span>
              </button>
            )}
          </nav>
        </div>

        <button
          onClick={handleLogout}
          className="w-full px-4 py-2 bg-emerald-900 rounded-lg text-emerald-200 hover:text-white text-sm font-semibold transition-colors mt-6"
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
            {activeTab === 'returns' && 'Customer Returns & Invoice Lookup'}
            {activeTab === 'ocr' && 'AI Supplier Invoice Scanner'}
          </h1>
        </header>

        {activeTab === 'dashboard' && (
          <DashboardOverview onNavigate={setActiveTab} userRole={user?.role} />
        )}

        {activeTab === 'catalogue' && (
          <MedicineCatalogue
            prefillData={ocrPrefill}
            onClearPrefill={() => setOcrPrefill(null)}
          />
        )}

        {activeTab === 'pos' && <PosBilling />}

        {activeTab === 'returns' && <CustomerReturns />}

        {activeTab === 'ocr' && <OcrScanner onPrefill={handleOcrPrefill} />}
      </main>
    </div>
  );
}