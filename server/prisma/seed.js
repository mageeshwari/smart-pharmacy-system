import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // 1. Create a Pharmacy
  const pharmacy = await prisma.pharmacy.create({
    data: {
      pharmacyName: 'City Health Pharmacy',
      licenseNumber: 'DL-2026-998877',
      address: '123 Main Bazaar, Tindivanam',
      contactNumber: '9876543210'
    }
  });

  // 2. Hash a default password
  const passwordHash = await bcrypt.hash('Password123', 10);

  // 3. Create the Owner and Cashier Users
  await prisma.user.createMany({
    data: [
      {
        fullName: 'Admin Owner',
        email: 'owner@pharmacy.com',
        phone: '9988776655',
        passwordHash,
        role: 'OWNER',
        pharmacyId: pharmacy.pharmacyId
      },
      {
        fullName: 'Counter Cashier',
        email: 'cashier@pharmacy.com',
        phone: '8877665544',
        passwordHash,
        role: 'CASHIER',
        pharmacyId: pharmacy.pharmacyId
      }
    ]
  });

  // 4. Create a Global Medicine
  const medicine1 = await prisma.medicine.create({
    data: {
      medicineName: 'Dolo 650',
      brandName: 'Micro Labs',
      genericName: 'Paracetamol',
      strength: '650mg',
      dosageForm: 'Tablet',
      manufacturer: 'Micro Labs Ltd',
      drugSchedule: 'OTC'
    }
  });

  // 5. Link Medicine to the Pharmacy & Set Price
  const pharmacyMed1 = await prisma.pharmacyMedicine.create({
    data: {
      pharmacyId: pharmacy.pharmacyId,
      medicineId: medicine1.medicineId,
      baseUnit: 'Tablet',
      reorderThreshold: 50,
      reorderQuantity: 100,
      sellingPrice: 2.00,
      taxRate: 12.00
    }
  });

  // 6. Add a Batch of Medicine (Stock)
  await prisma.medicineBatch.create({
    data: {
      pharmacyMedicineId: pharmacyMed1.pharmacyMedicineId,
      batchNumber: 'DL-2026-X',
      manufacturingDate: new Date('2026-01-01'),
      expiryDate: new Date('2027-12-31'),
      purchasePrice: 1.50,
      mrp: 30.00,
      receivedQuantity: 150,
      availableQuantity: 150
    }
  });

  console.log('✅ Seed completed! You can now log in as owner@pharmacy.com');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });