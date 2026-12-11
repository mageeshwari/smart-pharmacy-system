import { useState, useEffect } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

export default function DashboardOverview({ onNavigate, userRole }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/dashboard/summary', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.message || 'Failed to load dashboard summary');
      }

      const data = await response.json();
      setSummary(data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const handleDismissNotification = async (notificationId) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`http://localhost:5000/api/dashboard/notifications/${notificationId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      setSummary((prev) => ({
        ...prev,
        notifications: prev.notifications.filter((n) => n.notificationId !== notificationId),
      }));
    } catch (err) {
      console.error('Failed to dismiss notification:', err);
    }
  };

  if (loading) return <div className="p-4 text-slate-500 font-medium">Loading analytics...</div>;
  if (error) return <div className="p-4 text-red-500 font-medium">Error: {error}</div>;
  if (!summary) return null;

  const { kpis, salesTrend, topMedicines, lowStockItems, expiringBatches, notifications } = summary;

  // 7-Day Revenue Bar Chart Config
  const revenueChartData = {
    labels: salesTrend.map((d) => d.label),
    datasets: [
      {
        label: 'Daily Revenue (₹)',
        data: salesTrend.map((d) => d.revenue),
        backgroundColor: '#047857',
        borderRadius: 6,
      },
    ],
  };

  const revenueChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: (value) => `₹${value}`,
        },
      },
    },
  };

  // Top Selling Medicines Doughnut Chart Config
  const topMedChartData = {
    labels: topMedicines.map((m) => m.name),
    datasets: [
      {
        label: 'Units Sold',
        data: topMedicines.map((m) => m.unitsSold),
        backgroundColor: ['#047857', '#10b981', '#34d399', '#0ea5e9', '#f59e0b'],
        borderWidth: 1,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Unread System Notifications Banner */}
      {notifications.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
              Active System Alerts ({notifications.length})
            </h3>
          </div>
          <div className="space-y-2">
            {notifications.map((note) => (
              <div
                key={note.notificationId}
                className="flex items-center justify-between gap-4 bg-white px-3 py-2 rounded-lg border border-amber-200 text-xs"
              >
                <span className="text-slate-700 font-medium">{note.message}</span>
                <button
                  onClick={() => handleDismissNotification(note.notificationId)}
                  className="text-amber-800 hover:underline font-semibold shrink-0"
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-400">Today&apos;s Revenue</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            ₹{kpis.todayRevenue.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{kpis.todayBillsCount} bill(s) generated today</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-400">Active Catalogue</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{kpis.activeMedicinesCount}</p>
          <p className="text-xs text-slate-500 mt-1">
            {kpis.totalUnexpiredUnits} total unexpired units
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-400">Low-Stock Alerts</p>
          <p
            className={`text-2xl font-bold mt-1 ${
              kpis.lowStockCount > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {kpis.lowStockCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">At or below reorder threshold</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs font-semibold uppercase text-slate-400">Expiring Within 90d</p>
          <p
            className={`text-2xl font-bold mt-1 ${
              kpis.expiringBatchesCount > 0 ? 'text-amber-600' : 'text-emerald-700'
            }`}
          >
            {kpis.expiringBatchesCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Batches requiring FEFO priority</p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-bold text-slate-800">Last 7 Days Sales Revenue</h3>
            <button
              onClick={() => onNavigate('pos')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Open POS Billing →
            </button>
          </div>
          <div className="h-64">
            <Bar data={revenueChartData} options={revenueChartOptions} />
          </div>
        </div>

        <div className="lg:col-span-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Top Dispensed Medicines</h3>
          {topMedicines.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 text-center">
              Complete a POS sale to see top-selling medicine distribution.
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center">
              <Doughnut
                data={topMedChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
                  },
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Actionable Watchlists: Low Stock & Expiry Risk */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low Stock Watchlist */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-800">Low-Stock Reorder Watchlist</h3>
            {userRole === 'OWNER' && (
              <button
                onClick={() => onNavigate('catalogue')}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                + Restock in Catalogue
              </button>
            )}
          </div>
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3">Medicine</th>
                <th className="p-3">Available</th>
                <th className="p-3">Threshold</th>
                <th className="p-3 text-right">Suggested Order</th>
              </tr>
            </thead>
            <tbody>
              {lowStockItems.map((item) => (
                <tr key={item.pharmacyMedicineId} className="border-b border-slate-100">
                  <td className="p-3 font-semibold text-slate-800">
                    {item.medicineName} {item.strength}
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded font-bold">
                      {item.currentStock} {item.baseUnit}s
                    </span>
                  </td>
                  <td className="p-3">{item.reorderThreshold}</td>
                  <td className="p-3 text-right font-semibold text-emerald-700">
                    +{item.reorderQuantity} {item.baseUnit}s
                  </td>
                </tr>
              ))}
              {lowStockItems.length === 0 && (
                <tr>
                  <td colSpan="4" className="p-6 text-center text-slate-400">
                    All active medicines are above their reorder thresholds.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Expiry Watchlist */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50">
            <h3 className="text-sm font-bold text-slate-800">Batch Expiry Watchlist (≤ 90 Days)</h3>
          </div>
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3">Medicine & Batch</th>
                <th className="p-3">Stock Left</th>
                <th className="p-3">Expiry Date</th>
                <th className="p-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {expiringBatches.map((batch) => {
                const isExpired = batch.daysToExpiry < 0;
                const isUrgent = batch.daysToExpiry >= 0 && batch.daysToExpiry <= 30;
                return (
                  <tr key={batch.batchId} className="border-b border-slate-100">
                    <td className="p-3">
                      <span className="font-semibold text-slate-800 block">
                        {batch.medicineName} {batch.strength}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Batch: {batch.batchNumber}
                      </span>
                    </td>
                    <td className="p-3">
                      {batch.availableQuantity} {batch.baseUnit}s
                    </td>
                    <td className="p-3">{new Date(batch.expiryDate).toLocaleDateString()}</td>
                    <td className="p-3 text-right">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          isExpired
                            ? 'bg-red-100 text-red-700'
                            : isUrgent
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-yellow-50 text-yellow-700'
                        }`}
                      >
                        {isExpired ? 'EXPIRED' : `${batch.daysToExpiry}d left`}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {expiringBatches.length === 0 && (
                <tr>
                  <td colSpan="4" className="p-6 text-center text-slate-400">
                    No active batches expiring within the next 90 days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}