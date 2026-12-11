import { useState, useEffect, useMemo } from 'react';

export default function PosBilling() {
  const [medicines, setMedicines] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [patientName, setPatientName] = useState('');
  const [prescriberName, setPrescriberName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedReceipt, setCompletedReceipt] = useState(null);

  const fetchPosData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };

      const [medRes, salesRes] = await Promise.all([
        fetch('http://localhost:5000/api/medicines', { headers }),
        fetch('http://localhost:5000/api/sales', { headers }),
      ]);

      if (!medRes.ok) throw new Error('Failed to load medicines');
      const medData = await medRes.json();
      setMedicines(medData);

      if (salesRes.ok) {
        const salesData = await salesRes.json();
        setRecentSales(salesData);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosData();
  }, []);

  // Calculate unexpired available stock for each medicine
  const enrichedMedicines = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    return medicines.map((item) => {
      const validBatches = (item.batches || []).filter(
        (b) => b.availableQuantity > 0 && new Date(b.expiryDate) >= todayStart
      );
      const availableStock = validBatches.reduce((sum, b) => sum + b.availableQuantity, 0);
      return { ...item, availableStock };
    });
  }, [medicines]);

  const filteredMedicines = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return enrichedMedicines;
    return enrichedMedicines.filter(
      (item) =>
        item.medicine.medicineName.toLowerCase().includes(q) ||
        item.medicine.genericName.toLowerCase().includes(q) ||
        item.medicine.brandName.toLowerCase().includes(q)
    );
  }, [enrichedMedicines, searchTerm]);

  const addToCart = (med) => {
    setError('');
    if (med.availableStock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((c) => c.pharmacyMedicineId === med.pharmacyMedicineId);
      if (existing) {
        if (existing.quantity >= med.availableStock) return prev;
        return prev.map((c) =>
          c.pharmacyMedicineId === med.pharmacyMedicineId
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      return [
        ...prev,
        {
          pharmacyMedicineId: med.pharmacyMedicineId,
          medicineName: med.medicine.medicineName,
          strength: med.medicine.strength,
          drugSchedule: med.medicine.drugSchedule,
          baseUnit: med.baseUnit,
          unitPrice: Number(med.sellingPrice),
          taxRate: Number(med.taxRate),
          maxStock: med.availableStock,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (pharmacyMedicineId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.pharmacyMedicineId !== pharmacyMedicineId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.maxStock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean)
    );
  };

  const removeFromCart = (pharmacyMedicineId) => {
    setCart((prev) => prev.filter((item) => item.pharmacyMedicineId !== pharmacyMedicineId));
  };

  const requiresPrescription = useMemo(
    () => cart.some((item) => item.drugSchedule === 'H' || item.drugSchedule === 'H1'),
    [cart]
  );

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxAmount = 0;

    cart.forEach((item) => {
      const lineBase = item.unitPrice * item.quantity;
      const lineTax = (lineBase * item.taxRate) / 100;
      subtotal += lineBase;
      taxAmount += lineTax;
    });

    subtotal = Number(subtotal.toFixed(2));
    taxAmount = Number(taxAmount.toFixed(2));
    const cleanDiscount = Math.min(Math.max(0, Number(discount) || 0), subtotal);
    const grandTotal = Number(Math.max(0, subtotal + taxAmount - cleanDiscount).toFixed(2));

    return { subtotal, taxAmount, discount: cleanDiscount, grandTotal };
  }, [cart, discount]);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setSubmitting(true);
    setError('');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/sales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cart.map((item) => ({
            pharmacyMedicineId: item.pharmacyMedicineId,
            quantity: item.quantity,
          })),
          discount: totals.discount,
          paymentMethod,
          patientName,
          prescriberName,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Checkout failed');
      }

      setCompletedReceipt(data);
      setCart([]);
      setDiscount(0);
      setPatientName('');
      setPrescriberName('');
      await fetchPosData(); // Refresh stock & recent sales
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-4 text-slate-500 font-medium">Loading POS terminal...</div>;

  return (
    <div className="space-y-8">
      {/* Completed Invoice Receipt Banner */}
      {completedReceipt && (
        <div className="bg-white border-2 border-emerald-600 rounded-xl p-6 shadow-md space-y-4">
          <div className="flex justify-between items-start border-b border-slate-200 pb-4">
            <div>
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded uppercase">
                Payment Confirmed • {completedReceipt.payments?.[0]?.method}
              </span>
              <h2 className="text-xl font-bold text-slate-800 mt-2">
                Invoice #{completedReceipt.billNumber}
              </h2>
              <p className="text-xs text-slate-500">
                Date: {new Date(completedReceipt.saleDate).toLocaleString()} • Cashier:{' '}
                {completedReceipt.cashier?.fullName}
              </p>
              {(completedReceipt.patientName || completedReceipt.prescriberName) && (
                <p className="text-xs text-slate-600 mt-1">
                  Patient: <strong>{completedReceipt.patientName}</strong> | Dr.{' '}
                  <strong>{completedReceipt.prescriberName}</strong>
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="px-3 py-1.5 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
              >
                Print Receipt
              </button>
              <button
                onClick={() => setCompletedReceipt(null)}
                className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800"
              >
                Close Receipt
              </button>
            </div>
          </div>

          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 font-semibold">
              <tr>
                <th className="p-2">Medicine</th>
                <th className="p-2">Batch Deducted</th>
                <th className="p-2">Qty</th>
                <th className="p-2">Unit Price</th>
                <th className="p-2">GST</th>
                <th className="p-2 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {completedReceipt.items.map((item) => (
                <tr key={item.saleItemId} className="border-b border-slate-100">
                  <td className="p-2 font-medium text-slate-800">
                    {item.pharmacyMedicine?.medicine?.medicineName}{' '}
                    {item.pharmacyMedicine?.medicine?.strength}
                  </td>
                  <td className="p-2 font-mono text-slate-500">{item.batch?.batchNumber}</td>
                  <td className="p-2">
                    {item.quantity} {item.unit}(s)
                  </td>
                  <td className="p-2">₹{item.unitPrice}</td>
                  <td className="p-2">
                    ₹{item.taxAmount} ({item.taxRate}%)
                  </td>
                  <td className="p-2 text-right font-semibold text-slate-800">₹{item.lineTotal}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-end text-sm pt-2">
            <div className="w-64 space-y-1 text-slate-600">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>₹{completedReceipt.subtotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax (GST):</span>
                <span>₹{completedReceipt.taxAmount}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount:</span>
                <span>- ₹{completedReceipt.discount}</span>
              </div>
              <div className="flex justify-between font-bold text-base text-slate-900 border-t border-slate-200 pt-1">
                <span>Grand Total:</span>
                <span>₹{completedReceipt.grandTotal}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column POS Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Medicine Selector */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <input
              type="text"
              placeholder="Search medicine by name, generic salt, or brand..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredMedicines.map((med) => {
              const outOfStock = med.availableStock <= 0;
              return (
                <button
                  key={med.pharmacyMedicineId}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(med)}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    outOfStock
                      ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                      : 'bg-white border-slate-200 hover:border-emerald-600 hover:shadow-sm'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="font-bold text-slate-800 text-sm">
                        {med.medicine.medicineName} {med.medicine.strength}
                      </p>
                      <p className="text-xs text-slate-500">
                        {med.medicine.genericName} • {med.medicine.brandName}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        med.medicine.drugSchedule === 'OTC'
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {med.medicine.drugSchedule}
                    </span>
                  </div>

                  <div className="flex justify-between items-center mt-4 pt-3 border-t border-slate-100">
                    <span className="font-bold text-emerald-700 text-sm">
                      ₹{med.sellingPrice}{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        / {med.baseUnit} (+{med.taxRate}% GST)
                      </span>
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        outOfStock ? 'text-red-600' : 'text-slate-600'
                      }`}
                    >
                      {outOfStock ? 'Out of Stock' : `${med.availableStock} left`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Active Cart & Checkout */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleCheckout}
            className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 space-y-4 sticky top-6"
          >
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-800">Current Customer Bill</h2>
              <span className="text-xs font-semibold text-slate-500">{cart.length} item(s)</span>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                {error}
              </div>
            )}

            {/* Cart Items List */}
            {cart.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                Click any medicine on the left to add it to the bill.
              </div>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.pharmacyMedicineId}
                    className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-100"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {item.medicineName} {item.strength}
                      </p>
                      <p className="text-xs text-slate-500">
                        ₹{item.unitPrice} × {item.quantity} (+{item.taxRate}% GST)
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.pharmacyMedicineId, -1)}
                        className="w-6 h-6 rounded bg-white border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100"
                      >
                        -
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-slate-800">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.pharmacyMedicineId, 1)}
                        className="w-6 h-6 rounded bg-white border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-100"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.pharmacyMedicineId)}
                        className="ml-1 text-red-500 hover:text-red-700 text-xs font-bold px-1"
                        title="Remove item"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Schedule H / H1 Prescription Fields */}
            {requiresPrescription && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                <p className="text-xs font-bold text-amber-800">
                  Schedule H/H1 Drug in Cart — Prescription Details Required
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Patient Name *"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-amber-300 rounded text-xs focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Doctor / Prescriber *"
                    value={prescriberName}
                    onChange={(e) => setPrescriberName(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-amber-300 rounded text-xs focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Discount & Payment Mode */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            </div>

            {/* Totals Breakdown */}
            <div className="space-y-1.5 text-sm text-slate-600 pt-2 border-t border-slate-100">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>GST Tax</span>
                <span>₹{totals.taxAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount</span>
                <span>- ₹{totals.discount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Grand Total</span>
                <span className="text-emerald-700">₹{totals.grandTotal.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={cart.length === 0 || submitting}
              className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold text-sm rounded-lg shadow-sm transition-colors"
            >
              {submitting ? 'Processing Bill...' : 'Complete Sale & Generate Bill'}
            </button>
          </form>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-700">Recent POS Bills</h3>
        </div>
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
            <tr>
              <th className="p-3">Bill #</th>
              <th className="p-3">Date & Time</th>
              <th className="p-3">Cashier</th>
              <th className="p-3">Items</th>
              <th className="p-3">Payment</th>
              <th className="p-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {recentSales.map((sale) => (
              <tr key={sale.saleId} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="p-3 font-mono text-xs font-semibold text-slate-800">
                  {sale.billNumber}
                </td>
                <td className="p-3 text-xs">{new Date(sale.saleDate).toLocaleString()}</td>
                <td className="p-3 text-xs">{sale.cashier?.fullName}</td>
                <td className="p-3 text-xs">{sale.items?.length || 0} line(s)</td>
                <td className="p-3">
                  <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded text-xs font-semibold">
                    {sale.payments?.[0]?.method || 'PAID'}
                  </span>
                </td>
                <td className="p-3 text-right font-bold text-slate-800">₹{sale.grandTotal}</td>
              </tr>
            ))}
            {recentSales.length === 0 && (
              <tr>
                <td colSpan="6" className="p-6 text-center text-xs text-slate-400">
                  No sales recorded yet. Complete your first bill above!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}