import { Request, Response, NextFunction } from 'express';
import { verifyAuthToken } from '../auth';
import { db } from '../db';
import { AuthUser } from '../types';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  authToken?: {
    jti: string;
    exp: number;
  };
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'অনুগ্রহ করে আপনার একাউন্টে লগইন করুন।' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'অনুগ্রহ করে আপনার একাউন্টে লগইন করুন।' });
    }

    const verified = verifyAuthToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে বা টোকেন অবৈধ। আবার লগইন করুন।' });
    }

    const user = await db.getUserById(verified.userId);
    if (!user) {
      return res.status(401).json({ error: 'ব্যবহারকারী খুঁজে পাওয়া যায়নি। আবার লগইন করুন।' });
    }

    if (user.status === 'blocked') {
      return res.status(403).json({
        error: 'আপনার একাউন্টটি সাময়িকভাবে বন্ধ (Blocked) করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।'
      });
    }

    if ((user.tokenVersion ?? 0) !== verified.tokenVersion) {
      return res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।' });
    }

    req.user = {
      _id: user._id,
      name: user.name,
      mobileNo: user.mobileNo,
      role: user.role,
      status: user.status
    };
    req.authToken = {
      jti: verified.jti,
      exp: verified.exp
    };

    next();
  } catch {
    return res.status(401).json({ error: 'অনুমোদন যাচাই করতে ব্যর্থ হয়েছে। আবার লগইন করুন।' });
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'অনুগ্রহ করে আপনার একাউন্টে লগইন করুন।' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'এই পেজে প্রবেশের জন্য অ্যাডমিন অনুমতি প্রয়োজন।' });
  }
  next();
}

export async function requireProjectOwnership(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?._id;
    const { projectId } = req.params;
    if (!userId) {
      return res.status(401).json({ error: 'অনুগ্রহ করে আপনার একাউন্টে লগইন করুন।' });
    }
    if (!projectId) {
      return res.status(400).json({ error: 'প্রজেক্ট আইডি পাওয়া যায়নি।' });
    }

    const project = await db.getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ error: 'প্রজেক্টটি পাওয়া যায়নি।' });
    }

    next();
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'প্রজেক্ট যাচাই করতে সমস্যা হয়েছে।' });
  }
}
