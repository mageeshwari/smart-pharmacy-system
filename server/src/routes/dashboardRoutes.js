import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/dashboard/summary - Aggregated KPIs, 7-day sales chart, low stock, expiry alerts & notifications
router.get('/summary', authenticateToken, async (req, res) => {
  try {
    const pharmacyId = req.user.pharmacyId;

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date(startOfToday);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

    const ninetyDaysFromNow = new Date(startOfToday);
    ninetyDaysFromNow.setDate(ninetyDaysFromNow.getDate() + 90);

    // Run queries in parallel for fast dashboard loading
    const [todaySales, recentSales, inventory, saleItems, notifications] = await Promise.all([
      prisma.sale.findMany({
        where: {
          pharmacyId,
          saleDate: { gte: startOfToday },
        },
        select: { grandTotal: true },
      }),
      prisma.sale.findMany({
        where: {
          pharmacyId,
          saleDate: { gte: sevenDaysAgo },
        },
        select: { saleDate: true, grandTotal: true },
      }),
      prisma.pharmacyMedicine.findMany({
        where: {
          pharmacyId,
          status: 'ACTIVE',
        },
        include: {
          medicine: true,
          batches: {
            where: { availableQuantity: { gt: 0 } },
            orderBy: { expiryDate: 'asc' },
          },
        },
      }),
      prisma.saleItem.findMany({
        where: {
          sale: { pharmacyId },
        },
        include: {
          pharmacyMedicine: {
            include: { medicine: true },
          },
        },
      }),
      prisma.notification.findMany({
        where: {
          pharmacyId,
          isRead: false,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    // 1. Today's KPIs
    const todayRevenue = todaySales.reduce((sum, s) => sum + Number(s.grandTotal), 0);
    const todayBillsCount = todaySales.length;

    // 2. Low-Stock Items & Near-Expiry Batches
    const lowStockItems = [];
    const expiringBatches = [];
    let totalUnexpiredUnits = 0;

    for (const item of inventory) {
      let validStock = 0;

      for (const batch of item.batches) {
        const expDate = new Date(batch.expiryDate);
        const daysToExpiry = Math.ceil((expDate - startOfToday) / (1000 * 60 * 60 * 24));

        if (expDate >= startOfToday) {
          validStock += batch.availableQuantity;
        }

        if (expDate <= ninetyDaysFromNow) {
          expiringBatches.push({
            batchId: batch.batchId,
            batchNumber: batch.batchNumber,
            medicineName: item.medicine.medicineName,
            strength: item.medicine.strength,
            availableQuantity: batch.availableQuantity,
            baseUnit: item.baseUnit,
            expiryDate: batch.expiryDate,
            daysToExpiry,
          });
        }
      }

      totalUnexpiredUnits += validStock;

      if (validStock <= item.reorderThreshold) {
        lowStockItems.push({
          pharmacyMedicineId: item.pharmacyMedicineId,
          medicineName: item.medicine.medicineName,
          strength: item.medicine.strength,
          brandName: item.medicine.brandName,
          baseUnit: item.baseUnit,
          currentStock: validStock,
          reorderThreshold: item.reorderThreshold,
          reorderQuantity: item.reorderQuantity,
        });
      }
    }

    // Sort expiring batches by earliest expiry date first
    expiringBatches.sort((a, b) => a.daysToExpiry - b.daysToExpiry);

    // 3. Build 7-Day Revenue Trend (fills 0 for days with no sales)
    const dailyMap = new Map();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(d.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      dailyMap.set(key, { date: key, label, revenue: 0, bills: 0 });
    }

    for (const sale of recentSales) {
      const key = new Date(sale.saleDate).toISOString().slice(0, 10);
      if (dailyMap.has(key)) {
        const entry = dailyMap.get(key);
        entry.revenue = Number((entry.revenue + Number(sale.grandTotal)).toFixed(2));
        entry.bills += 1;
      }
    }
    const salesTrend = Array.from(dailyMap.values());

    // 4. Top Selling Medicines by Units Sold
    const medSalesMap = new Map();
    for (const si of saleItems) {
      const med = si.pharmacyMedicine?.medicine;
      if (!med) continue;
      const key = si.pharmacyMedicineId;
      const existing = medSalesMap.get(key) || {
        name: `${med.medicineName} ${med.strength}`,
        unitsSold: 0,
        revenue: 0,
      };
      existing.unitsSold += si.quantity;
      existing.revenue = Number((existing.revenue + Number(si.lineTotal)).toFixed(2));
      medSalesMap.set(key, existing);
    }
    const topMedicines = Array.from(medSalesMap.values())
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 5);

    res.json({
      kpis: {
        todayRevenue: Number(todayRevenue.toFixed(2)),
        todayBillsCount,
        activeMedicinesCount: inventory.length,
        totalUnexpiredUnits,
        lowStockCount: lowStockItems.length,
        expiringBatchesCount: expiringBatches.length,
      },
      salesTrend,
      topMedicines,
      lowStockItems,
      expiringBatches,
      notifications,
    });
  } catch (error) {
    console.error('Error loading dashboard summary:', error);
    res.status(500).json({ message: 'Failed to load dashboard analytics.' });
  }
});

// PATCH /api/dashboard/notifications/:id/read - Dismiss a notification
router.patch('/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    const notificationId = parseInt(req.params.id, 10);
    await prisma.notification.updateMany({
      where: {
        notificationId,
        pharmacyId: req.user.pharmacyId,
      },
      data: { isRead: true },
    });
    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Error updating notification:', error);
    res.status(500).json({ message: 'Failed to update notification.' });
  }
});

export default router;