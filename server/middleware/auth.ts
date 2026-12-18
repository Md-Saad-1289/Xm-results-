import { Request, Response, NextFunction } from 'express';
import {
  AUTH_COOKIE_NAME,
  buildClearSessionCookieHeader,
  parseCookies,
  verifyAuthToken
} from '../auth';
import { db } from '../db';
import { AuthUser } from '../types';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  impersonatedBy?: {
    _id: string;
    name: string;
    mobileNo: string;
  };
  authToken?: {
    jti: string;
    exp: number;
  };
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getExpectedHost(req: Request): string {
  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost || req.headers.host;
  return typeof rawHost === 'string' ? rawHost.split(',')[0].trim().toLowerCase() : '';
}

function isOriginTrusted(req: Request): boolean {
  const expectedHost = getExpectedHost(req);
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  if (typeof originHeader === 'string' && originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (!expectedHost || originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  } else if (typeof refererHeader === 'string' && refererHeader) {
    try {
      const refererHost = new URL(refererHeader).host.toLowerCase();
      if (!expectedHost || refererHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const hasSameOriginHeader =
    (typeof originHeader === 'string' && originHeader.length > 0) ||
    (typeof refererHeader === 'string' && refererHeader.length > 0);

  return hasCustomHeader || hasSameOriginHeader;
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  let authSource: 'bearer' | 'cookie' | null = null;
  try {
    let token = '';
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
      if (token) {
        authSource = 'bearer';
      }
    }

    if (!token) {
      const cookies = parseCookies(req.headers.cookie);
      if (cookies[AUTH_COOKIE_NAME]) {
        token = cookies[AUTH_COOKIE_NAME];
        authSource = 'cookie';
      }
    }

    if (!token || !authSource) {
      return res.status(401).json({ error: 'অনুগ্রহ করে আপনার একাউন্টে লগইন করুন।' });
    }

    if (authSource === 'cookie' && MUTATING_METHODS.has(req.method.toUpperCase()) && !isOriginTrusted(req)) {
      return res.status(403).json({ error: 'নিরাপত্তা যাচাইকরণ ব্যর্থ হয়েছে। পেজ রিলোড করে আবার চেষ্টা করুন।' });
    }

    const verified = verifyAuthToken(token);
    if (!verified) {
      if (authSource === 'cookie') {
        res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
      }
      return res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে বা টোকেন অবৈধ। আবার লগইন করুন।' });
    }

    const user = await db.getUserById(verified.userId);
    if (!user) {
      if (authSource === 'cookie') {
        res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
      }
      return res.status(401).json({ error: 'ব্যবহারকারী খুঁজে পাওয়া যায়নি। আবার লগইন করুন।' });
    }

    if (user.status === 'blocked') {
      if (authSource === 'cookie') {
        res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
      }
      return res.status(403).json({
        error: 'আপনার একাউন্টটি সাময়িকভাবে বন্ধ (Blocked) করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।'
      });
    }

    if ((user.tokenVersion ?? 0) !== verified.tokenVersion) {
      if (authSource === 'cookie') {
        res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
      }
      return res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।' });
    }

    if (verified.imp) {
      const adminUser = await db.getUserById(verified.imp.adminId);
      if (
        !adminUser ||
        adminUser.role !== 'admin' ||
        adminUser.status !== 'active' ||
        (adminUser.tokenVersion ?? 0) !== verified.imp.adminTv
      ) {
        if (authSource === 'cookie') {
          res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
        }
        return res.status(401).json({ error: 'মূল অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।' });
      }
      req.impersonatedBy = {
        _id: adminUser._id,
        name: adminUser.name,
        mobileNo: adminUser.mobileNo
      };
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
  if (req.impersonatedBy) {
    return res.status(403).json({ error: 'অন্য অ্যাকাউন্টে অবস্থানকালে অ্যাডমিন প্যানেল ব্যবহার করা যাবে না। প্রথমে নিজ অ্যাডমিন অ্যাকাউন্টে ফিরুন।' });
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
