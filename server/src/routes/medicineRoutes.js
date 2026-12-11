import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = express.Router();
const prisma = new PrismaClient();

// GET /api/medicines - Fetch all active medicines for the logged-in user's pharmacy
router.get('/', authenticateToken, async (req, res) => {
  try {
    const pharmacyId = req.user.pharmacyId;

    const inventory = await prisma.pharmacyMedicine.findMany({
      where: {
        pharmacyId: pharmacyId,
        status: 'ACTIVE',
      },
      include: {
        medicine: true,
        batches: true,
      },
      orderBy: {
        pharmacyMedicineId: 'desc',
      },
    });

    res.json(inventory);
  } catch (error) {
    console.error('Error fetching medicines:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// POST /api/medicines - Add a new medicine, initial batch, and stock ledger entry
router.post('/', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'OWNER' && req.user.role !== 'ADMIN') {
      return res.status(403).json({ message: 'Only pharmacy owners can add medicines.' });
    }

    const pharmacyId = req.user.pharmacyId;
    const userId = req.user.userId || req.user.id;

    const {
      medicineName,
      brandName,
      genericName,
      strength,
      dosageForm,
      manufacturer,
      barcode,
      drugSchedule,
      baseUnit,
      reorderThreshold,
      reorderQuantity,
      sellingPrice,
      taxRate,
      batchNumber,
      manufacturingDate,
      expiryDate,
      purchasePrice,
      mrp,
      receivedQuantity,
    } = req.body;

    const qty = parseInt(receivedQuantity, 10);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Find existing global medicine or create a new one
      let medicine = await tx.medicine.findFirst({
        where: {
          medicineName: medicineName.trim(),
          brandName: brandName.trim(),
          strength: strength.trim(),
        },
      });

      if (!medicine) {
        medicine = await tx.medicine.create({
          data: {
            medicineName: medicineName.trim(),
            brandName: brandName.trim(),
            genericName: genericName.trim(),
            strength: strength.trim(),
            dosageForm: dosageForm.trim(),
            manufacturer: manufacturer.trim(),
            barcode: barcode && barcode.trim() !== '' ? barcode.trim() : null,
            drugSchedule: drugSchedule || 'OTC',
          },
        });
      }

      // 2. Link medicine to this pharmacy (or update pricing/thresholds if already linked)
      const pharmacyMedicine = await tx.pharmacyMedicine.upsert({
        where: {
          pharmacyId_medicineId: {
            pharmacyId: pharmacyId,
            medicineId: medicine.medicineId,
          },
        },
        update: {
          baseUnit: baseUnit.trim(),
          reorderThreshold: parseInt(reorderThreshold, 10),
          reorderQuantity: parseInt(reorderQuantity, 10),
          sellingPrice: parseFloat(sellingPrice),
          taxRate: parseFloat(taxRate),
          status: 'ACTIVE',
        },
        create: {
          pharmacyId: pharmacyId,
          medicineId: medicine.medicineId,
          baseUnit: baseUnit.trim(),
          reorderThreshold: parseInt(reorderThreshold, 10),
          reorderQuantity: parseInt(reorderQuantity, 10),
          sellingPrice: parseFloat(sellingPrice),
          taxRate: parseFloat(taxRate),
          status: 'ACTIVE',
        },
      });

      // 3. Create the initial stock batch
      const batch = await tx.medicineBatch.create({
        data: {
          pharmacyMedicineId: pharmacyMedicine.pharmacyMedicineId,
          batchNumber: batchNumber.trim(),
          manufacturingDate: new Date(manufacturingDate),
          expiryDate: new Date(expiryDate),
          purchasePrice: parseFloat(purchasePrice),
          mrp: parseFloat(mrp),
          receivedQuantity: qty,
          availableQuantity: qty,
        },
      });

      // 4. Record the RECEIPT in the immutable stock ledger
      await tx.stockTransaction.create({
        data: {
          pharmacyId: pharmacyId,
          batchId: batch.batchId,
          transactionType: 'RECEIPT',
          quantityChange: qty,
          balanceAfter: qty,
          performedBy: userId,
        },
      });

      return { medicine, pharmacyMedicine, batch };
    });

    res.status(201).json({
      message: 'Medicine and initial batch added successfully',
      data: result,
    });
  } catch (error) {
    console.error('Error adding medicine:', error);
    if (error.code === 'P2002') {
      return res.status(400).json({
        message: 'Duplicate entry: Batch number or barcode already exists.',
      });
    }
    res.status(500).json({ message: 'Failed to save medicine to database.' });
  }
});

export default router;