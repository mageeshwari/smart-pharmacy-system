# Smart Pharmacy Inventory & POS Management System

A full-stack multi-tenant pharmacy management platform built with **React, Node.js, Express, MySQL, Prisma ORM, Chart.js, and Tesseract.js OCR**. Designed around an immutable stock ledger, automated FEFO (First-Expiry, First-Out) batch allocation, regulatory drug schedule enforcement, and client-side AI invoice scanning.

## Key Features

- **Role-Based Access Control (JWT + bcrypt):** Separate operational permissions for `OWNER` (full inventory, OCR restocking, analytics) and `CASHIER` (POS billing and returns).
- **Batch-Wise Inventory & Immutable Ledger:** Tracks every stock movement (`RECEIPT`, `SALE`, `RETURN`) across `Medicine`, `PharmacyMedicine`, `MedicineBatch`, and `StockTransaction` using atomic Prisma transactions.
- **FEFO POS Billing Engine:** Automatically deducts sold units from the earliest-expiring valid batch, calculates item-level GST, enforces patient/prescriber logging for Schedule `H` and `H1` drugs, and triggers automated `LOW_STOCK` notifications.
- **Real-Time Analytics Dashboard:** Interactive Chart.js visualizations for 7-day revenue trends and top-dispensed medicines, plus live low-stock reorder and 90-day expiry watchlists.
- **AI Supplier Invoice Scanner (Tesseract.js):** Runs browser-based Optical Character Recognition with custom Regex post-processing to extract batch numbers, expiry dates, and quantities from supplier bills and pre-fill the restock form.
- **Invoice Lookup & Customer Returns:** Looks up historical bills by invoice number, prevents over-returning across partial returns, and routes items to `RESTOCK` (re-credited to batch stock) or `DAMAGED` write-offs.

## Tech Stack

- **Frontend:** React (Vite), Tailwind CSS, Chart.js (`react-chartjs-2`), Tesseract.js
- **Backend:** Node.js, Express.js, JWT, bcrypt
- **Database:** MySQL 8+, Prisma ORM

## Local Setup

### 1. Backend (`server/`)
```bash
cd server
npm install
npx prisma migrate dev
node prisma/seed.js
node src/index.js