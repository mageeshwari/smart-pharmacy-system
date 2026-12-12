import { useState, useEffect } from 'react';

const initialFormState = {
  medicineName: '',
  brandName: '',
  genericName: '',
  strength: '',
  dosageForm: 'Tablet',
  manufacturer: '',
  barcode: '',
  drugSchedule: 'OTC',
  baseUnit: 'Tablet',
  reorderThreshold: 20,
  reorderQuantity: 100,
  sellingPrice: '',
  taxRate: 12,
  batchNumber: '',
  manufacturingDate: '',
  expiryDate: '',
  purchasePrice: '',
  mrp: '',
  receivedQuantity: '',
};

export default function MedicineCatalogue({ prefillData, onClearPrefill }) {
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState(initialFormState);

  const fetchMedicines = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/medicines', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to fetch medicines');
      }

      const data = await response.json();
      setMedicines(data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMedicines();
  }, []);
  useEffect(() => {
  if (!prefillData) return;

  // Convert MM/YY or MM/YYYY from OCR into YYYY-MM-DD for the date picker
  let formattedExpiry = '';
  if (prefillData.expiryDate && prefillData.expiryDate !== 'Not found') {
    const parts = prefillData.expiryDate.split(/[\/\-]/);
    if (parts.length === 2) {
      const month = parts[0].padStart(2, '0');
      const rawYear = parts[1].length === 2 ? `20${parts[1]}` : parts[1];
      if (Number(month) >= 1 && Number(month) <= 12) {
        formattedExpiry = `${rawYear}-${month}-28`;
      }
    }
  }

  setFormData((prev) => ({
    ...prev,
    batchNumber:
      prefillData.batchNumber && prefillData.batchNumber !== 'Not found'
        ? prefillData.batchNumber
        : prev.batchNumber,
    expiryDate: formattedExpiry || prev.expiryDate,
    receivedQuantity:
      prefillData.quantity && prefillData.quantity !== 'Not found'
        ? prefillData.quantity
        : prev.receivedQuantity,
  }));

  setShowForm(true);
  if (onClearPrefill) onClearPrefill();
}, [prefillData, onClearPrefill]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');

    try {
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/medicines', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to add medicine');
      }

      setFormData(initialFormState);
      setShowForm(false);
      await fetchMedicines();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-4 text-slate-500 font-medium">Loading inventory...</div>;
  if (error) return <div className="p-4 text-red-500 font-medium">Error: {error}</div>;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">
          Total Active Medicines: <span className="font-semibold text-slate-800">{medicines.length}</span>
        </p>
        <button
          onClick={() => {
            setShowForm(!showForm);
            setFormError('');
          }}
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
        >
          {showForm ? 'Cancel' : '+ Add Medicine'}
        </button>
      </div>

      {/* Add Medicine Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6"
        >
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-800">Add New Medicine & Initial Stock Batch</h2>
            <p className="text-xs text-slate-500">
              Creates the drug record, sets pharmacy pricing, and logs an initial RECEIPT in the stock ledger.
            </p>
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
              {formError}
            </div>
          )}

          {/* Section 1: Drug Details */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
              1. Drug Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Medicine Name *</label>
                <input
                  type="text"
                  name="medicineName"
                  required
                  placeholder="e.g., Azithral 500"
                  value={formData.medicineName}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Brand Name *</label>
                <input
                  type="text"
                  name="brandName"
                  required
                  placeholder="e.g., Alembic"
                  value={formData.brandName}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Generic Salt *</label>
                <input
                  type="text"
                  name="genericName"
                  required
                  placeholder="e.g., Azithromycin"
                  value={formData.genericName}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Strength *</label>
                <input
                  type="text"
                  name="strength"
                  required
                  placeholder="e.g., 500mg"
                  value={formData.strength}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dosage Form *</label>
                <select
                  name="dosageForm"
                  value={formData.dosageForm}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                >
                  <option value="Tablet">Tablet</option>
                  <option value="Capsule">Capsule</option>
                  <option value="Syrup">Syrup</option>
                  <option value="Injection">Injection</option>
                  <option value="Ointment">Ointment</option>
                  <option value="Drops">Drops</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Manufacturer *</label>
                <input
                  type="text"
                  name="manufacturer"
                  required
                  placeholder="e.g., Alembic Pharmaceuticals"
                  value={formData.manufacturer}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Drug Schedule *</label>
                <select
                  name="drugSchedule"
                  value={formData.drugSchedule}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                >
                  <option value="OTC">OTC (Over The Counter)</option>
                  <option value="H">Schedule H (Prescription)</option>
                  <option value="H1">Schedule H1 (Strict Rx)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Barcode (Optional)</label>
                <input
                  type="text"
                  name="barcode"
                  placeholder="e.g., 8901234567890"
                  value={formData.barcode}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Pharmacy Pricing & Thresholds */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
              2. Pharmacy Pricing & Stock Rules
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Base Unit *</label>
                <input
                  type="text"
                  name="baseUnit"
                  required
                  placeholder="Tablet / Bottle"
                  value={formData.baseUnit}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Price (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  name="sellingPrice"
                  required
                  placeholder="24.00"
                  value={formData.sellingPrice}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GST Tax Rate (%) *</label>
                <input
                  type="number"
                  step="0.01"
                  name="taxRate"
                  required
                  value={formData.taxRate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reorder Alert At *</label>
                <input
                  type="number"
                  name="reorderThreshold"
                  required
                  value={formData.reorderThreshold}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reorder Qty *</label>
                <input
                  type="number"
                  name="reorderQuantity"
                  required
                  value={formData.reorderQuantity}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Initial Batch Details */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
              3. Initial Batch & Opening Stock
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Number *</label>
                <input
                  type="text"
                  name="batchNumber"
                  required
                  placeholder="B-2026-01"
                  value={formData.batchNumber}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mfg Date *</label>
                <input
                  type="date"
                  name="manufacturingDate"
                  required
                  value={formData.manufacturingDate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Date *</label>
                <input
                  type="date"
                  name="expiryDate"
                  required
                  value={formData.expiryDate}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Price (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  name="purchasePrice"
                  required
                  placeholder="18.50"
                  value={formData.purchasePrice}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">MRP (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  name="mrp"
                  required
                  placeholder="25.00"
                  value={formData.mrp}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Received Qty *</label>
                <input
                  type="number"
                  name="receivedQuantity"
                  required
                  min="1"
                  placeholder="50"
                  value={formData.receivedQuantity}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors"
            >
              {submitting ? 'Saving...' : 'Save Medicine'}
            </button>
          </div>
        </form>
      )}

      {/* Inventory Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200">
            <tr>
              <th className="p-4">Medicine Name</th>
              <th className="p-4">Generic / Brand</th>
              <th className="p-4">Schedule</th>
              <th className="p-4">Stock Level</th>
              <th className="p-4">Selling Price</th>
            </tr>
          </thead>
          <tbody>
            {medicines.map((item) => {
              const totalStock =
                item.batches?.reduce((sum, batch) => sum + batch.availableQuantity, 0) || 0;
              const isLowStock = totalStock <= item.reorderThreshold;

              return (
                <tr
                  key={item.pharmacyMedicineId}
                  className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                >
                  <td className="p-4 font-medium text-slate-800">
                    {item.medicine.medicineName} {item.medicine.strength}
                    <span className="block text-xs font-normal text-slate-400">
                      {item.medicine.dosageForm} • {item.batches?.length || 0} batch(es)
                    </span>
                  </td>
                  <td className="p-4">
                    <span className="text-slate-800 font-medium">{item.medicine.genericName}</span>
                    <span className="block text-xs text-slate-500">{item.medicine.brandName}</span>
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        item.medicine.drugSchedule === 'OTC'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.medicine.drugSchedule}
                    </span>
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2 py-1 rounded text-xs font-bold ${
                        isLowStock ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {totalStock} {item.baseUnit}s
                    </span>
                  </td>
                  <td className="p-4 font-medium text-slate-800">
                    ₹{item.sellingPrice}
                    <span className="block text-xs font-normal text-slate-400">
                      +{item.taxRate}% GST
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {medicines.length === 0 && (
          <div className="p-8 text-center text-slate-500">No medicines found in the catalogue.</div>
        )}
      </div>
    </div>
  );
}