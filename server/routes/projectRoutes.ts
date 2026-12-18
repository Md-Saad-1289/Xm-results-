import { Router, Response } from 'express';
import { db } from '../db';
import { AuthenticatedRequest } from '../middleware/auth';

const router = Router();

// GET all projects for authenticated user
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const projects = await db.getProjects(userId);
    res.json(projects);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'প্রজেক্ট তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

// GET single project
router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const project = await db.getProjectById(req.params.id, userId);
    if (!project) {
      return res.status(404).json({ error: 'প্রজেক্টটি পাওয়া যায়নি।' });
    }
    res.json(project);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'প্রজেক্ট লোড করতে সমস্যা হয়েছে।' });
  }
});

// GET project overview
router.get('/:id/overview', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const overview = await db.getProjectOverview(req.params.id, userId);
    if (!overview) {
      return res.status(404).json({ error: 'প্রজেক্টটি পাওয়া যায়নি।' });
    }
    res.json(overview);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'সারসংক্ষেপ লোড করতে ব্যর্থ হয়েছে।' });
  }
});

// POST create project
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { name, totalWorkingDays, entryMode, instituteName, examName, className, sectionName } = req.body ?? {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'প্রজেক্টের নাম অবশ্যই পূরণ করতে হবে।' });
    }

    const workingDays = Number(totalWorkingDays);
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      return res.status(400).json({ error: 'মোট কার্যদিবস একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।' });
    }

    const newProject = await db.createProject(userId, name, workingDays, {
      entryMode: entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code',
      instituteName: typeof instituteName === 'string' ? instituteName : '',
      examName: typeof examName === 'string' ? examName : '',
      className: typeof className === 'string' ? className : '',
      sectionName: typeof sectionName === 'string' ? sectionName : ''
    });
    res.status(201).json(newProject);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'প্রজেক্ট তৈরি করতে ব্যর্থ হয়েছে।' });
  }
});

// PUT update project
router.put('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { name, totalWorkingDays, entryMode, instituteName, examName, className, sectionName } = req.body ?? {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'প্রজেক্টের নাম অবশ্যই পূরণ করতে হবে।' });
    }

    const workingDays = Number(totalWorkingDays);
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      return res.status(400).json({ error: 'মোট কার্যদিবস একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।' });
    }

    const updated = await db.updateProject(req.params.id, userId, name, workingDays, {
      entryMode: entryMode === 'direct-marks' || entryMode === 'kata-code' ? entryMode : undefined,
      instituteName: typeof instituteName === 'string' ? instituteName : undefined,
      examName: typeof examName === 'string' ? examName : undefined,
      className: typeof className === 'string' ? className : undefined,
      sectionName: typeof sectionName === 'string' ? sectionName : undefined
    });
    if (!updated) {
      return res.status(404).json({ error: 'প্রজেক্টটি পাওয়া যায়নি।' });
    }
    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'প্রজেক্ট আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

// PATCH update project entryMode
router.patch('/:id/entry-mode', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { entryMode } = req.body ?? {};
    if (entryMode !== 'kata-code' && entryMode !== 'direct-marks') {
      return res.status(400).json({ error: 'অবৈধ এন্ট্রি মোড নির্বাচন করা হয়েছে।' });
    }

    const updated = await db.updateProjectEntryMode(req.params.id, userId, entryMode);
    if (!updated) {
      return res.status(404).json({ error: 'প্রজেক্টটি পাওয়া যায়নি।' });
    }
    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'মোড পরিবর্তন করতে ব্যর্থ হয়েছে।' });
  }
});

// DELETE project
router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const success = await db.deleteProject(req.params.id, userId);
    if (!success) {
      return res.status(404).json({ error: 'প্রজেক্টটি পাওয়া যায়নি।' });
    }
    res.json({ message: 'প্রজেক্ট সফলভাবে মুছে ফেলা হয়েছে।' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'প্রজেক্ট মুছতে ব্যর্থ হয়েছে।' });
  }
});

export default router;
