import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/sales - Fetch recent sales for the logged-in user's pharmacy
router.get('/', authenticateToken, async (req, res) => {
  try {
    const pharmacyId = req.user.pharmacyId;

    const sales = await prisma.sale.findMany({
      where: { pharmacyId },
      include: {
        cashier: {
          select: { fullName: true, role: true },
        },
        items: {
          include: {
            pharmacyMedicine: {
              include: { medicine: true },
            },
            batch: {
              select: { batchNumber: true, expiryDate: true },
            },
          },
        },
        payments: true,
      },
      orderBy: { saleDate: 'desc' },
      take: 20,
    });

    res.json(sales);
  } catch (error) {
    console.error('Error fetching sales:', error);
    res.status(500).json({ message: 'Failed to load sales history.' });
  }
});

// POST /api/sales - Process a POS checkout with FEFO batch deduction
router.post('/', authenticateToken, async (req, res) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const cashierId = req.user.userId || req.user.id;
    const { items, discount = 0, paymentMethod = 'CASH', patientName, prescriberName } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Cart cannot be empty.' });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const createdSale = await prisma.$transaction(async (tx) => {
      let subtotal = 0;
      let totalTaxAmount = 0;
      let requiresPrescription = false;

      const preparedSaleItems = [];
      const batchUpdates = [];
      const lowStockAlerts = [];

      for (const cartItem of items) {
        const requestedQty = parseInt(cartItem.quantity, 10);
        if (!requestedQty || requestedQty <= 0) {
          throw new Error('Invalid item quantity in cart.');
        }

        const pharmacyMed = await tx.pharmacyMedicine.findFirst({
          where: {
            pharmacyMedicineId: parseInt(cartItem.pharmacyMedicineId, 10),
            pharmacyId,
            status: 'ACTIVE',
          },
          include: {
            medicine: true,
            batches: {
              where: {
                availableQuantity: { gt: 0 },
                expiryDate: { gte: todayStart },
              },
              orderBy: { expiryDate: 'asc' }, // FEFO: Earliest expiry first
            },
          },
        });

        if (!pharmacyMed) {
          throw new Error('One or more selected medicines are unavailable.');
        }

        if (pharmacyMed.medicine.drugSchedule === 'H' || pharmacyMed.medicine.drugSchedule === 'H1') {
          requiresPrescription = true;
        }

        const totalAvailable = pharmacyMed.batches.reduce(
          (sum, b) => sum + b.availableQuantity,
          0
        );

        if (totalAvailable < requestedQty) {
          throw new Error(
            `Insufficient unexpired stock for ${pharmacyMed.medicine.medicineName} (Available: ${totalAvailable} ${pharmacyMed.baseUnit}s).`
          );
        }

        // Allocate quantity across batches using FEFO
        let remainingToAllocate = requestedQty;
        const unitPrice = Number(pharmacyMed.sellingPrice);
        const taxRate = Number(pharmacyMed.taxRate);

        for (const batch of pharmacyMed.batches) {
          if (remainingToAllocate <= 0) break;

          const takeQty = Math.min(batch.availableQuantity, remainingToAllocate);
          const lineBase = unitPrice * takeQty;
          const lineTax = Number(((lineBase * taxRate) / 100).toFixed(2));
          const lineTotal = Number((lineBase + lineTax).toFixed(2));

          subtotal += lineBase;
          totalTaxAmount += lineTax;

          preparedSaleItems.push({
            batchId: batch.batchId,
            pharmacyMedicineId: pharmacyMed.pharmacyMedicineId,
            quantity: takeQty,
            unit: pharmacyMed.baseUnit,
            unitPrice: Number(unitPrice.toFixed(2)),
            taxRate: Number(taxRate.toFixed(2)),
            taxAmount: lineTax,
            lineTotal,
          });

          const newBalance = batch.availableQuantity - takeQty;
          batchUpdates.push({
            batchId: batch.batchId,
            takeQty,
            newBalance,
          });

          remainingToAllocate -= takeQty;
        }

        // Check if total remaining stock drops at or below reorder threshold
        const remainingAfterSale = totalAvailable - requestedQty;
        if (remainingAfterSale <= pharmacyMed.reorderThreshold) {
          lowStockAlerts.push({
            pharmacyMedicineId: pharmacyMed.pharmacyMedicineId,
            message: `Low stock alert: ${pharmacyMed.medicine.medicineName} (${pharmacyMed.medicine.strength}) has ${remainingAfterSale} ${pharmacyMed.baseUnit}(s) left.`,
          });
        }
      }

      if (requiresPrescription && (!patientName?.trim() || !prescriberName?.trim())) {
        throw new Error('Patient Name and Prescriber Name are required for Schedule H/H1 medicines.');
      }

      subtotal = Number(subtotal.toFixed(2));
      totalTaxAmount = Number(totalTaxAmount.toFixed(2));
      const cleanDiscount = Math.min(Math.max(0, Number(discount) || 0), subtotal);
      const grandTotal = Number(Math.max(0, subtotal + totalTaxAmount - cleanDiscount).toFixed(2));

      const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomPart = Math.floor(1000 + Math.random() * 9000);
      const billNumber = `INV-${datePart}-${randomPart}`;

      // 1. Create Sale, SaleItems, and Payment together
      const sale = await tx.sale.create({
        data: {
          pharmacyId,
          cashierId,
          billNumber,
          subtotal,
          discount: Number(cleanDiscount.toFixed(2)),
          taxAmount: totalTaxAmount,
          grandTotal,
          paymentStatus: 'PAID',
          patientName: patientName?.trim() || null,
          prescriberName: prescriberName?.trim() || null,
          items: {
            create: preparedSaleItems,
          },
          payments: {
            create: {
              method: paymentMethod,
              amount: grandTotal,
            },
          },
        },
        include: {
          cashier: { select: { fullName: true } },
          items: {
            include: {
              pharmacyMedicine: { include: { medicine: true } },
              batch: { select: { batchNumber: true, expiryDate: true } },
            },
          },
          payments: true,
        },
      });

      // 2. Deduct batch stock & log SALE entries in StockTransaction
      for (const update of batchUpdates) {
        await tx.medicineBatch.update({
          where: { batchId: update.batchId },
          data: { availableQuantity: update.newBalance },
        });

        await tx.stockTransaction.create({
          data: {
            pharmacyId,
            batchId: update.batchId,
            transactionType: 'SALE',
            quantityChange: -update.takeQty,
            balanceAfter: update.newBalance,
            referenceId: sale.saleId,
            performedBy: cashierId,
          },
        });
      }

      // 3. Create low-stock notifications if threshold reached
      for (const alert of lowStockAlerts) {
        await tx.notification.create({
          data: {
            pharmacyId,
            type: 'LOW_STOCK',
            referenceId: alert.pharmacyMedicineId,
            message: alert.message,
          },
        });
      }

      return sale;
    });

    res.status(201).json(createdSale);
  } catch (error) {
    console.error('POS Checkout Error:', error);
    res.status(400).json({ message: error.message || 'Failed to complete sale.' });
  }
});

export default router;
// GET /api/sales/invoice/:billNumber - Look up a bill for returns
router.get('/invoice/:billNumber', authenticateToken, async (req, res) => {
  try {
    const { billNumber } = req.params;
    const sale = await prisma.sale.findUnique({
      where: {
        pharmacyId_billNumber: {
          pharmacyId: req.user.pharmacyId,
          billNumber: billNumber.trim()
        }
      },
      include: {
        cashier: { select: { fullName: true } },
        items: {
          include: {
            pharmacyMedicine: { include: { medicine: true } },
            batch: true,
            returnItems: true // Include previous returns to prevent over-returning
          }
        },
        payments: true
      }
    });

    if (!sale) return res.status(404).json({ message: 'Invoice not found.' });
    res.json(sale);
  } catch (error) {
    console.error('Error fetching invoice:', error);
    res.status(500).json({ message: 'Failed to look up invoice.' });
  }
});

// POST /api/sales/returns - Process a customer return
router.post('/returns', authenticateToken, async (req, res) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const processorId = req.user.userId || req.user.id;
    const { saleId, reason, returnItems } = req.body;

    if (!returnItems || returnItems.length === 0) {
      return res.status(400).json({ message: 'No items selected for return.' });
    }

    const processedReturn = await prisma.$transaction(async (tx) => {
      // 1. Create the base SaleReturn record
      const saleReturn = await tx.saleReturn.create({
        data: {
          saleId: parseInt(saleId, 10),
          processedBy: processorId,
          reason: reason.trim() || 'Customer Return',
        }
      });

      // 2. Process each returned item
      for (const item of returnItems) {
        const qty = parseInt(item.quantity, 10);
        
        await tx.saleReturnItem.create({
          data: {
            returnId: saleReturn.returnId,
            saleItemId: item.saleItemId,
            batchId: item.batchId,
            quantity: qty,
            disposition: item.disposition, // 'RESTOCK' or 'DAMAGED'
          }
        });

        // 3. If RESTOCK, add back to inventory and log in StockTransaction
        if (item.disposition === 'RESTOCK') {
          const batch = await tx.medicineBatch.findUnique({
            where: { batchId: item.batchId }
          });

          const newBalance = batch.availableQuantity + qty;

          await tx.medicineBatch.update({
            where: { batchId: item.batchId },
            data: { availableQuantity: newBalance }
          });

          await tx.stockTransaction.create({
            data: {
              pharmacyId,
              batchId: item.batchId,
              transactionType: 'RETURN',
              quantityChange: qty,
              balanceAfter: newBalance,
              referenceId: saleReturn.returnId,
              performedBy: processorId,
            }
          });
        }
      }
      return saleReturn;
    });

    res.status(201).json({ message: 'Return processed successfully.', returnId: processedReturn.returnId });
  } catch (error) {
    console.error('Return Error:', error);
    res.status(500).json({ message: 'Failed to process return.' });
  }
});