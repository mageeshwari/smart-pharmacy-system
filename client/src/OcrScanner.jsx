import { useState } from 'react';
import Tesseract from 'tesseract.js';

export default function OcrScanner({ onPrefill }) {
  const [imagePath, setImagePath] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStatus, setProgressStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [parsedData, setParsedData] = useState(null);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImagePath(URL.createObjectURL(file));
      setOcrText('');
      setParsedData(null);
      setProgress(0);
    }
  };

  const processImage = async () => {
    if (!imagePath) return;

    setIsProcessing(true);
    setOcrText('');
    setParsedData(null);

    try {
      const result = await Tesseract.recognize(imagePath, 'eng', {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setProgress(Math.round(m.progress * 100));
          }
          setProgressStatus(m.status);
        },
      });

      const text = result.data.text;
      setOcrText(text);
      extractInvoiceData(text);
    } catch (error) {
      console.error('OCR Error:', error);
      setOcrText('Failed to read image. Please try a clearer photo.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Smarter Regex-based NLP to find tabular invoice patterns and fix OCR typos
  const extractInvoiceData = (text) => {
    const data = {
      batchNumber: 'Not found',
      expiryDate: 'Not found',
      quantity: 'Not found',
    };

    // 1. BATCH: Look for labels first. Fallback: grab any standalone 5-10 character uppercase/number block
    const batchMatch =
      text.match(/(?:Batch|B\.?No|Lot)[\s:-]*([A-Z0-9-]+)/i) ||
      text.match(/\b([A-Z0-9]{5,10})\b/);
    if (batchMatch) data.batchNumber = batchMatch[1];

    // 2. EXPIRY: Catch severe OCR typos like 'ov27' (where '0'='o', and '/'='v')
    const expMatch = text.match(/\b([oO0-9]{1,2}[\/\-a-zA-Z][0-9]{2,4})\b/);
    if (expMatch) {
      data.expiryDate = expMatch[1].replace(/[oO]/g, '0').replace(/[a-zA-Z]/g, '/');
    }

    // 3. QUANTITY: Look for 'Qty' label, OR find a number immediately followed by 'tab', 'cap', or 'strip'
    const qtyMatch =
      text.match(/(?:Qty|Quantity)[\s:-]*(\d+)/i) ||
      text.match(/\b(\d+)\s*(?:tab|cap|strip)/i);
    if (qtyMatch) data.quantity = qtyMatch[1];

    setParsedData(data);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
        <div className="border-b border-slate-100 pb-4 mb-4">
          <h2 className="text-lg font-bold text-slate-800">AI Supplier Invoice Scanner</h2>
          <p className="text-xs text-slate-500">
            Upload an image of a purchase bill. The system will use Tesseract OCR to extract inventory data.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Left Side: Upload & Process */}
          <div className="space-y-4">
            <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:bg-slate-50 transition-colors">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
              />
            </div>

            {imagePath && (
              <div className="space-y-4">
                <img
                  src={imagePath}
                  alt="Invoice preview"
                  className="max-h-64 rounded-lg border border-slate-200 mx-auto"
                />
                <button
                  type="button"
                  onClick={processImage}
                  disabled={isProcessing}
                  className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold text-sm rounded-lg shadow-sm transition-colors"
                >
                  {isProcessing ? 'AI Scanning...' : 'Extract Data with OCR'}
                </button>
              </div>
            )}

            {isProcessing && (
              <div className="space-y-1">
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div
                    className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
                <p className="text-xs text-center text-slate-500 font-mono uppercase">
                  {progressStatus} - {progress}%
                </p>
              </div>
            )}
          </div>

          {/* Right Side: Extraction Results */}
          <div className="space-y-4">
            {parsedData ? (
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl space-y-4">
                <h3 className="text-sm font-bold text-emerald-800">Extracted Structured Data</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between bg-white p-2 rounded border border-emerald-100">
                    <span className="font-semibold text-slate-600">Batch Number:</span>
                    <span className="font-mono text-emerald-700">{parsedData.batchNumber}</span>
                  </div>
                  <div className="flex justify-between bg-white p-2 rounded border border-emerald-100">
                    <span className="font-semibold text-slate-600">Expiry Date:</span>
                    <span className="font-mono text-emerald-700">{parsedData.expiryDate}</span>
                  </div>
                  <div className="flex justify-between bg-white p-2 rounded border border-emerald-100">
                    <span className="font-semibold text-slate-600">Quantity:</span>
                    <span className="font-mono text-emerald-700">{parsedData.quantity}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPrefill && onPrefill(parsedData)}
                  className="w-full py-2 bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-600 hover:text-white font-semibold text-sm rounded-lg transition-colors"
                >
                  Pre-fill Restock Form
                </button>
              </div>
            ) : (
              <div className="h-32 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center text-xs text-slate-400">
                Awaiting extraction...
              </div>
            )}

            {ocrText && (
              <div className="space-y-1">
                <h3 className="text-xs font-bold text-slate-700 uppercase">Raw OCR Output</h3>
                <textarea
                  readOnly
                  value={ocrText}
                  className="w-full h-48 p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}