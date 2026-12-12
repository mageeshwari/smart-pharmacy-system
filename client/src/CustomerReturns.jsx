import { useState } from 'react';

export default function CustomerReturns() {
  const [billNumber, setBillNumber] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reason, setReason] = useState('');
  
  // Track quantities and dispositions being returned
  const [returnPayload, setReturnPayload] = useState({});

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!billNumber.trim()) return;

    setLoading(true);
    setError('');
    setSuccess('');
    setInvoice(null);
    setReturnPayload({});

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`http://localhost:5000/api/sales/invoice/${billNumber}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Invoice not found');
      
      setInvoice(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReturnChange = (saleItemId, batchId, field, value) => {
    setReturnPayload(prev => {
      const current = prev[saleItemId] || { saleItemId, batchId, quantity: 0, disposition: 'RESTOCK' };
      return {
        ...prev,
        [saleItemId]: { ...current, [field]: value }
      };
    });
  };

  const handleSubmitReturn = async () => {
    const itemsToReturn = Object.values(returnPayload).filter(item => item.quantity > 0);
    
    if (itemsToReturn.length === 0) {
      setError('Please specify at least one item quantity to return.');
      return;
    }

    setLoading(true);
    setError('');
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/sales/returns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          saleId: invoice.saleId,
          reason,
          returnItems: itemsToReturn
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Failed to process return');

      setSuccess('Return processed successfully! Inventory has been updated.');
      setInvoice(null);
      setBillNumber('');
      setReturnPayload({});
      setReason('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800 mb-4">Invoice Lookup & Returns</h2>
        
        <form onSubmit={handleSearch} className="flex gap-4">
          <input
            type="text"
            placeholder="Enter Bill Number (e.g., INV-20261211-1234)"
            value={billNumber}
            onChange={(e) => setBillNumber(e.target.value)}
            className="flex-1 px-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600 font-mono"
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-sm rounded-lg transition-colors"
          >
            {loading && !invoice ? 'Searching...' : 'Lookup Bill'}
          </button>
        </form>

        {error && <div className="mt-4 p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">{error}</div>}
        {success && <div className="mt-4 p-3 bg-emerald-50 text-emerald-800 text-sm rounded-lg border border-emerald-200 font-semibold">{success}</div>}
      </div>

      {invoice && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
          <div className="flex justify-between items-start border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800">{invoice.billNumber}</h3>
              <p className="text-sm text-slate-500">Date: {new Date(invoice.saleDate).toLocaleString()}</p>
              <p className="text-sm text-slate-500">Cashier: {invoice.cashier?.fullName}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-600">Grand Total</p>
              <p className="text-2xl font-bold text-emerald-700">₹{invoice.grandTotal}</p>
            </div>
          </div>

          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="p-3">Medicine & Batch</th>
                <th className="p-3">Sold Qty</th>
                <th className="p-3">Prior Returns</th>
                <th className="p-3">Return Qty</th>
                <th className="p-3">Condition (Action)</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map(item => {
                const previouslyReturned = item.returnItems?.reduce((sum, r) => sum + r.quantity, 0) || 0;
                const maxReturnable = item.quantity - previouslyReturned;
                const currentReturnVal = returnPayload[item.saleItemId]?.quantity || '';
                
                return (
                  <tr key={item.saleItemId} className="border-b border-slate-100">
                    <td className="p-3">
                      <span className="font-semibold text-slate-800 block">
                        {item.pharmacyMedicine?.medicine?.medicineName} {item.pharmacyMedicine?.medicine?.strength}
                      </span>
                      <span className="font-mono text-xs text-slate-400">Batch: {item.batch?.batchNumber}</span>
                    </td>
                    <td className="p-3 font-semibold">{item.quantity}</td>
                    <td className="p-3 text-red-500">{previouslyReturned > 0 ? previouslyReturned : '-'}</td>
                    <td className="p-3">
                      <input
                        type="number"
                        min="0"
                        max={maxReturnable}
                        disabled={maxReturnable === 0}
                        value={currentReturnVal}
                        onChange={(e) => handleReturnChange(item.saleItemId, item.batchId, 'quantity', parseInt(e.target.value) || 0)}
                        className="w-20 px-2 py-1 border border-slate-300 rounded text-sm disabled:bg-slate-100"
                        placeholder="0"
                      />
                    </td>
                    <td className="p-3">
                      <select
                        disabled={maxReturnable === 0 || !currentReturnVal}
                        value={returnPayload[item.saleItemId]?.disposition || 'RESTOCK'}
                        onChange={(e) => handleReturnChange(item.saleItemId, item.batchId, 'disposition', e.target.value)}
                        className="px-2 py-1 border border-slate-300 rounded text-sm disabled:bg-slate-100"
                      >
                        <option value="RESTOCK">Restock (Add to Inventory)</option>
                        <option value="DAMAGED">Damaged (Write Off)</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex gap-4 items-end pt-4">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reason for Return</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Customer changed mind, Damaged packaging"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              onClick={handleSubmitReturn}
              disabled={loading}
              className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm rounded-lg transition-colors"
            >
              {loading ? 'Processing...' : 'Process Return & Update Stock'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}