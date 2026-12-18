import { Router, Response } from 'express';
import { db } from '../db';
import {
  buildSessionCookieHeader,
  hashPassword,
  IMPERSONATION_TTL_SECONDS,
  signAuthToken
} from '../auth';
import { AuthenticatedRequest } from '../middleware/auth';
import { UserRole, UserStatus } from '../types';

const router = Router();

// GET /api/admin/overview
router.get('/overview', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { search, filter } = req.query;
    const overview = await db.getAdminOverview();
    let users = overview.users;

    if (typeof filter === 'string') {
      if (filter === 'active') users = users.filter(u => u.status === 'active');
      else if (filter === 'blocked') users = users.filter(u => u.status === 'blocked');
      else if (filter === 'admin') users = users.filter(u => u.role === 'admin');
    }

    if (typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      users = users.filter(
        u =>
          u.name.toLowerCase().includes(q) ||
          u.mobileNo.toLowerCase().includes(q)
      );
    }

    res.json({
      stats: overview.stats,
      users
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'অ্যাডমিন তথ্য লোড করতে সমস্যা হয়েছে।' });
  }
});

// GET /api/admin/users/:id/projects
router.get('/users/:id/projects', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await db.getUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }
    const projects = await db.getAdminUserProjects(user._id);
    res.json({
      user: {
        _id: user._id,
        name: user.name,
        mobileNo: user.mobileNo,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt
      },
      projects
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'ইউজারের প্রজেক্ট তালিকা লোড করতে সমস্যা হয়েছে।' });
  }
});

// PATCH /api/admin/users/:id/status
router.patch('/users/:id/status', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body ?? {};

    if (typeof status !== 'string' || (status !== 'active' && status !== 'blocked')) {
      return res.status(400).json({ error: 'সঠিক স্ট্যাটাস (active বা blocked) প্রদান করুন।' });
    }

    if (id === req.user!._id) {
      return res.status(400).json({ error: 'আপনি নিজের অ্যাডমিন একাউন্ট ব্লক করতে পারবেন না।' });
    }

    const updated = await db.updateUserStatus(id, status as UserStatus);
    if (!updated) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }

    res.json({
      message: status === 'blocked' ? 'একাউন্টটি সাময়িকভাবে বন্ধ করা হয়েছে।' : 'একাউন্টটি পুনরায় সক্রিয় করা হয়েছে।',
      user: {
        _id: updated._id,
        name: updated.name,
        mobileNo: updated.mobileNo,
        role: updated.role,
        status: updated.status
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে।' });
  }
});

// PATCH /api/admin/users/:id/role
router.patch('/users/:id/role', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { role } = req.body ?? {};

    if (typeof role !== 'string' || (role !== 'user' && role !== 'admin')) {
      return res.status(400).json({ error: 'সঠিক রোল (user বা admin) প্রদান করুন।' });
    }

    if (id === req.user!._id && role !== 'admin') {
      return res.status(400).json({ error: 'আপনি নিজের অ্যাডমিন রোল অপসারণ করতে পারবেন না।' });
    }

    const updated = await db.updateUserRole(id, role as UserRole);
    if (!updated) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }

    res.json({
      message: role === 'admin' ? 'একাউন্টটিকে অ্যাডমিন রোল দেওয়া হয়েছে।' : 'একাউন্টটিকে সাধারণ ইউজার করা হয়েছে।',
      user: {
        _id: updated._id,
        name: updated.name,
        mobileNo: updated.mobileNo,
        role: updated.role,
        status: updated.status
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'রোল আপডেট করতে সমস্যা হয়েছে।' });
  }
});

// POST /api/admin/users/:id/reset-password
router.post('/users/:id/reset-password', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body ?? {};

    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    }

    const existing = await db.getUserById(id);
    if (!existing) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }

    const newHash = hashPassword(newPassword);
    const updated = await db.updateUserPasswordHash(id, newHash);
    if (!updated) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }

    res.json({ message: 'পাসওয়ার্ড সফলভাবে রিসেট করা হয়েছে।' });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'পাসওয়ার্ড রিসেট করতে সমস্যা হয়েছে।' });
  }
});

// POST /api/admin/users/:id/impersonate
router.post('/users/:id/impersonate', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (req.impersonatedBy) {
      return res.status(400).json({ error: 'একসাথে একাধিক অ্যাকাউন্ট সুইচ করা যাবে না। প্রথমে নিজ অ্যাডমিন অ্যাকাউন্টে ফিরুন।' });
    }

    if (id === req.user!._id) {
      return res.status(400).json({ error: 'আপনি ইতিমধ্যেই নিজের অ্যাকাউন্টে আছেন।' });
    }

    const [adminUser, targetUser] = await Promise.all([
      db.getUserById(req.user!._id),
      db.getUserById(id)
    ]);

    if (!adminUser || adminUser.role !== 'admin' || adminUser.status !== 'active') {
      return res.status(403).json({ error: 'অ্যাডমিন অনুমতি যাচাই করা যায়নি।' });
    }

    if (!targetUser) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }

    if (targetUser.status === 'blocked') {
      return res.status(400).json({ error: 'ব্লকড অ্যাকাউন্টে প্রবেশ করা যাবে না। প্রয়োজনে আগে অ্যাকাউন্টটি সক্রিয় করুন।' });
    }

    const token = signAuthToken(targetUser._id, targetUser.tokenVersion ?? 0, {
      adminId: adminUser._id,
      adminTv: adminUser.tokenVersion ?? 0
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(token, IMPERSONATION_TTL_SECONDS));

    res.json({
      token,
      user: {
        _id: targetUser._id,
        name: targetUser.name,
        mobileNo: targetUser.mobileNo,
        role: targetUser.role,
        status: targetUser.status
      },
      impersonatedBy: {
        _id: adminUser._id,
        name: adminUser.name,
        mobileNo: adminUser.mobileNo
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'অ্যাকাউন্টে প্রবেশ করতে সমস্যা হয়েছে।' });
  }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (id === req.user!._id) {
      return res.status(400).json({ error: 'আপনি নিজের অ্যাডমিন একাউন্ট মুছে ফেলতে পারবেন না।' });
    }

    const deleted = await db.deleteUserAndData(id);
    if (!deleted) {
      return res.status(404).json({ error: 'একাউন্টটি পাওয়া যায়নি।' });
    }

    res.json({ message: 'একাউন্ট এবং এর সকল প্রজেক্ট ও তথ্য স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || 'একাউন্ট মুছতে সমস্যা হয়েছে।' });
  }
});

export default router;
