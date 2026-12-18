import { Router, Response } from 'express';
import { db } from '../db';
import { AuthenticatedRequest } from '../middleware/auth';

const router = Router({ mergeParams: true });

// GET all subjects for a project
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const subjects = await db.getSubjects(projectId, userId);
    res.json(subjects);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'বিষয় তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

// POST create subject
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const { name, totalMarks, passMarks, isCompulsoryPass } = req.body ?? {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'বিষয়ের নাম অবশ্যই দিতে হবে।' });
    }

    const tMarks =
      typeof totalMarks === 'number' || (typeof totalMarks === 'string' && totalMarks.trim() !== '')
        ? Number(totalMarks)
        : NaN;
    if (!Number.isFinite(tMarks) || tMarks <= 0) {
      return res.status(400).json({ error: 'পূর্ণমান অবশ্যই ০-এর বেশি হতে হবে।' });
    }

    const pMarks =
      typeof passMarks === 'number' || (typeof passMarks === 'string' && passMarks.trim() !== '')
        ? Number(passMarks)
        : NaN;
    if (!Number.isFinite(pMarks) || pMarks < 0) {
      return res.status(400).json({ error: 'পাস নম্বর শূন্য বা তার বেশি হতে পারবে।' });
    }

    if (pMarks > tMarks) {
      return res.status(400).json({ error: 'পাস নম্বর কখনো পূর্ণমান (Total Marks)-এর বেশি হতে পারবে না।' });
    }

    const compulsoryPass = isCompulsoryPass !== false;
    const newSubject = await db.createSubject(projectId, userId, name, tMarks, pMarks, compulsoryPass);
    res.status(201).json(newSubject);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'বিষয় যোগ করতে ব্যর্থ হয়েছে।' });
  }
});

// PUT update subject
router.put('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const { name, totalMarks, passMarks, isCompulsoryPass } = req.body ?? {};

    const existing = await db.getSubjectById(id, userId);
    if (!existing || existing.projectId !== projectId) {
      return res.status(404).json({ error: 'বিষয়টি পাওয়া যায়নি।' });
    }

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'বিষয়ের নাম অবশ্যই দিতে হবে।' });
    }

    const tMarks =
      typeof totalMarks === 'number' || (typeof totalMarks === 'string' && totalMarks.trim() !== '')
        ? Number(totalMarks)
        : NaN;
    if (!Number.isFinite(tMarks) || tMarks <= 0) {
      return res.status(400).json({ error: 'পূর্ণমান অবশ্যই ০-এর বেশি হতে হবে।' });
    }

    const pMarks =
      typeof passMarks === 'number' || (typeof passMarks === 'string' && passMarks.trim() !== '')
        ? Number(passMarks)
        : NaN;
    if (!Number.isFinite(pMarks) || pMarks < 0) {
      return res.status(400).json({ error: 'পাস নম্বর শূন্য বা তার বেশি হতে পারবে।' });
    }

    if (pMarks > tMarks) {
      return res.status(400).json({ error: 'পাস নম্বর কখনো পূর্ণমান (Total Marks)-এর বেশি হতে পারবে না।' });
    }

    const compulsoryPass = isCompulsoryPass !== undefined ? isCompulsoryPass !== false : existing.isCompulsoryPass !== false;
    const updated = await db.updateSubject(id, userId, name, tMarks, pMarks, compulsoryPass);
    if (!updated) {
      return res.status(404).json({ error: 'বিষয়টি পাওয়া যায়নি।' });
    }
    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'বিষয় আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

// DELETE subject
router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const existing = await db.getSubjectById(id, userId);
    if (!existing || existing.projectId !== projectId) {
      return res.status(404).json({ error: 'বিষয়টি পাওয়া যায়নি।' });
    }
    const result = await db.deleteSubject(id, userId);
    if (!result.success) {
      return res.status(404).json({ error: 'বিষয়টি পাওয়া যায়নি।' });
    }
    res.json({
      message: 'বিষয় সফলভাবে মুছে ফেলা হয়েছে।',
      marksRemoved: result.marksCount
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'বিষয় মুছতে সমস্যা হয়েছে।' });
  }
});

export default router;
