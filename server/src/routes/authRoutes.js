import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';

const router = express.Router();
const prisma = new PrismaClient();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. Find the user by email
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // 2. Check the password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // 3. Generate a JWT Token
    // We include the user's role and pharmacyId so the frontend knows what they can access
    const token = jwt.sign(
      { 
        userId: user.userId, 
        role: user.role, 
        pharmacyId: user.pharmacyId 
      },
      process.env.JWT_SECRET || 'fallback_secret_key_for_development',
      { expiresIn: '12h' }
    );

    // 4. Send back the token and basic user info
    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.userId,
        fullName: user.fullName,
        role: user.role,
        pharmacyId: user.pharmacyId
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

export default router;