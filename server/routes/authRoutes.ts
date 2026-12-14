import { Router, Request, Response } from 'express';
import { db } from '../db';
import { hashPassword, normalizeMobileNo, signAuthToken, verifyPassword, revokeAuthToken } from '../auth';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';

const router = Router();

// Pre-computed dummy hash for constant-time user-not-found login checks
const DUMMY_PASSWORD_HASH = hashPassword('dummy-timing-guard-password');

// POST /api/auth/register
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, mobileNo, password } = req.body ?? {};

    if (typeof name !== 'string' || !name.trim() || name.trim().length < 2 || name.trim().length > 80) {
      return res.status(400).json({ error: 'পূর্ণ নাম দিন (কমপক্ষে ২ অক্ষর)।' });
    }

    const normalizedMobile = normalizeMobileNo(mobileNo);
    if (!normalizedMobile) {
      return res.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    }

    const existing = await db.getUserByMobileNo(normalizedMobile);
    if (existing) {
      return res.status(409).json({ error: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি একাউন্ট তৈরি করা আছে।' });
    }

    const passwordHash = hashPassword(password);
    const user = await db.createUser(name.trim(), normalizedMobile, passwordHash);
    const token = signAuthToken(user._id);

    res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        mobileNo: user.mobileNo
      }
    });
  } catch (error: any) {
    if (typeof error?.message === 'string' && error.message.includes('ইতিমধ্যে')) {
      return res.status(409).json({ error: error.message });
    }
    res.status(500).json({ error: error?.message || 'একাউন্ট তৈরি করতে সমস্যা হয়েছে।' });
  }
});

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { mobileNo, password } = req.body ?? {};

    const normalizedMobile = normalizeMobileNo(mobileNo);
    if (!normalizedMobile) {
      return res.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    }

    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'পাসওয়ার্ড দিন।' });
    }

    const user = await db.getUserByMobileNo(normalizedMobile);
    if (!user) {
      verifyPassword(password, DUMMY_PASSWORD_HASH);
      return res.status(401).json({ error: 'মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।' });
    }

    const isValid = verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।' });
    }

    const token = signAuthToken(user._id);
    res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        mobileNo: user.mobileNo
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'লগইন করতে সমস্যা হয়েছে।' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

// POST /api/auth/logout
router.post('/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.authToken) {
    revokeAuthToken(req.authToken.jti, req.authToken.exp);
  }
  res.json({ message: 'সফলভাবে লগআউট সম্পন্ন হয়েছে।' });
});

export default router;
