import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { db } from '../db';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  hashPassword,
  normalizeMobileNo,
  revokeAuthToken,
  signAuthToken,
  verifyPassword
} from '../auth';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';

const router = Router();

// Pre-computed dummy hash for constant-time user-not-found login checks
const DUMMY_PASSWORD_HASH = hashPassword('dummy-timing-guard-password');

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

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
    const user = await db.createUser(name.trim(), normalizedMobile, passwordHash, 'user');
    const token = signAuthToken(user._id, user.tokenVersion ?? 0);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));

    res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        mobileNo: user.mobileNo,
        role: user.role,
        status: user.status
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

    // Optional server-configured env admin override
    const envAdminMobile = normalizeMobileNo(process.env.ADMIN_MOBILE);
    const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
    if (envAdminMobile && envAdminPassword && normalizedMobile === envAdminMobile) {
      if (!timingSafeStringEqual(password, envAdminPassword)) {
        return res.status(401).json({ error: 'মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।' });
      }

      let adminUser = await db.getUserByMobileNo(envAdminMobile);
      const hashed = hashPassword(envAdminPassword);
      if (!adminUser) {
        adminUser = await db.createUser('অ্যাডমিন', envAdminMobile, hashed, 'admin');
      } else {
        if (adminUser.role !== 'admin') {
          adminUser = (await db.updateUserRole(adminUser._id, 'admin')) || adminUser;
        }
        if (adminUser.status !== 'active') {
          adminUser = (await db.updateUserStatus(adminUser._id, 'active')) || adminUser;
        }
      }

      const token = signAuthToken(adminUser._id, adminUser.tokenVersion ?? 0);
      res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
      return res.json({
        token,
        user: {
          _id: adminUser._id,
          name: adminUser.name,
          mobileNo: adminUser.mobileNo,
          role: 'admin',
          status: 'active'
        }
      });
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

    if (user.status === 'blocked') {
      return res.status(403).json({
        error: 'আপনার একাউন্টটি সাময়িকভাবে বন্ধ (Blocked) করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।'
      });
    }

    const token = signAuthToken(user._id, user.tokenVersion ?? 0);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
    res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        mobileNo: user.mobileNo,
        role: user.role,
        status: user.status
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'লগইন করতে সমস্যা হয়েছে।' });
  }
});

// GET /api/auth/admin-setup-status
router.get('/admin-setup-status', async (_req: Request, res: Response) => {
  try {
    const envConfigured = !!(normalizeMobileNo(process.env.ADMIN_MOBILE) && process.env.ADMIN_PASSWORD?.trim());
    const adminCount = await db.countAdmins();
    res.json({
      needsSetup: !envConfigured && adminCount === 0,
      envConfigured
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'স্ট্যাটাস যাচাই করতে সমস্যা হয়েছে।' });
  }
});

// POST /api/auth/admin-setup (one-time first-run admin claim; locks once any admin exists)
router.post('/admin-setup', async (req: Request, res: Response) => {
  try {
    const envConfigured = !!(normalizeMobileNo(process.env.ADMIN_MOBILE) && process.env.ADMIN_PASSWORD?.trim());
    const adminCount = await db.countAdmins();
    if (envConfigured || adminCount > 0) {
      return res.status(403).json({ error: 'অ্যাডমিন একাউন্ট ইতিমধ্যে সেটআপ করা আছে।' });
    }

    const { name, mobileNo, password } = req.body ?? {};
    const adminName = typeof name === 'string' && name.trim().length >= 2 ? name.trim() : 'অ্যাডমিন';

    const normalizedMobile = normalizeMobileNo(mobileNo);
    if (!normalizedMobile) {
      return res.status(400).json({ error: 'সঠিক মোবাইল নম্বর দিন (যেমন: 019XXXXXXXX)।' });
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    }

    const passwordHash = hashPassword(password);
    const existing = await db.getUserByMobileNo(normalizedMobile);
    let adminUser;
    if (existing) {
      await db.updateUserPasswordHash(existing._id, passwordHash);
      await db.updateUserStatus(existing._id, 'active');
      adminUser = (await db.updateUserRole(existing._id, 'admin')) || existing;
    } else {
      adminUser = await db.createUser(adminName, normalizedMobile, passwordHash, 'admin');
    }

    const token = signAuthToken(adminUser._id, adminUser.tokenVersion ?? 0);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
    res.status(201).json({
      token,
      user: {
        _id: adminUser._id,
        name: adminUser.name,
        mobileNo: adminUser.mobileNo,
        role: adminUser.role,
        status: adminUser.status
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'অ্যাডমিন সেটআপ করতে সমস্যা হয়েছে।' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    user: req.user,
    impersonatedBy: req.impersonatedBy ?? null
  });
});

// POST /api/auth/stop-impersonation
router.post('/stop-impersonation', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.impersonatedBy) {
      return res.status(400).json({ error: 'সক্রিয় কোনো অ্যাডমিন সুইচ সেশন পাওয়া যায়নি।' });
    }

    const adminUser = await db.getUserById(req.impersonatedBy._id);
    if (!adminUser || adminUser.role !== 'admin' || adminUser.status !== 'active') {
      res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
      return res.status(403).json({ error: 'মূল অ্যাডমিন অ্যাকাউন্টটি আর সক্রিয় নেই। অনুগ্রহ করে আবার লগইন করুন।' });
    }

    if (req.authToken) {
      revokeAuthToken(req.authToken.jti, req.authToken.exp);
    }

    const token = signAuthToken(adminUser._id, adminUser.tokenVersion ?? 0);
    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));

    res.json({
      token,
      user: {
        _id: adminUser._id,
        name: adminUser.name,
        mobileNo: adminUser.mobileNo,
        role: adminUser.role,
        status: adminUser.status
      },
      impersonatedBy: null
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'অ্যাডমিন অ্যাকাউন্টে ফিরতে সমস্যা হয়েছে।' });
  }
});

// POST /api/auth/logout
router.post('/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.authToken) {
    revokeAuthToken(req.authToken.jti, req.authToken.exp);
  }
  res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
  res.json({ message: 'সফলভাবে লগআউট সম্পন্ন হয়েছে।' });
});

export default router;
