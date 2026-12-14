import { Router, Response } from 'express';
import { db } from '../db';
import { AuthenticatedRequest } from '../middleware/auth';

const router = Router({ mergeParams: true });

// GET all mark entries for project (enriched with student and subject names)
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const [entries, students, subjects] = await Promise.all([
      db.getMarkEntries(projectId, userId),
      db.getStudents(projectId, userId),
      db.getSubjects(projectId, userId)
    ]);

    const studentMap = new Map(students.map(s => [s._id, s.name]));
    const subjectMap = new Map(subjects.map(s => [s._id, { name: s.name, totalMarks: s.totalMarks, passMarks: s.passMarks }]));

    const enriched = entries.map(entry => {
      const sub = subjectMap.get(entry.subjectId);
      return {
        ...entry,
        studentName: studentMap.get(entry.studentId) || 'অজানা শিক্ষার্থী',
        subjectName: sub ? sub.name : 'অজানা বিষয়',
        totalMarks: sub ? sub.totalMarks : 0,
        passMarks: sub ? sub.passMarks : 0
      };
    });

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'নম্বর এন্ট্রি তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

// GET identify kata code automatically (Verification endpoint)
router.get('/identify', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const { code } = req.query;

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'খাতার কোড প্রদান করুন।' });
    }

    const ident = await db.identifyKataCode(projectId, userId, code.trim());
    if (!ident) {
      return res.status(404).json({ error: 'এই কোডের কোনো শিক্ষার্থী বা বিষয় পাওয়া যায়নি।' });
    }

    res.json({
      studentId: ident.student._id,
      studentName: ident.student.name,
      subjectId: ident.subject._id,
      subjectName: ident.subject.name,
      totalMarks: ident.subject.totalMarks,
      passMarks: ident.subject.passMarks,
      isAlreadyEntered: ident.isAlreadyEntered,
      existingMark: ident.existingMark
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'কোড যাচাই করতে সমস্যা হয়েছে।' });
  }
});

// POST create mark entry (Only kataCode and obtainedMarks allowed!)
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const { kataCode, obtainedMarks } = req.body ?? {};

    if (!kataCode || typeof kataCode !== 'string' || !kataCode.trim()) {
      return res.status(400).json({ error: 'খাতার কোড অবশ্যই দিতে হবে।' });
    }

    if (
      obtainedMarks === undefined ||
      obtainedMarks === null ||
      obtainedMarks === '' ||
      (typeof obtainedMarks !== 'number' && typeof obtainedMarks !== 'string')
    ) {
      return res.status(400).json({ error: 'প্রাপ্ত নম্বর অবশ্যই দিতে হবে।' });
    }

    const marksNum = typeof obtainedMarks === 'string' && !obtainedMarks.trim() ? NaN : Number(obtainedMarks);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      return res.status(400).json({ error: 'প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।' });
    }

    const newEntry = await db.createMarkEntry(projectId, userId, kataCode, marksNum);

    // Enrich response with student and subject name
    const [student, subject] = await Promise.all([
      db.getStudentById(newEntry.studentId, userId),
      db.getSubjectById(newEntry.subjectId, userId)
    ]);

    res.status(201).json({
      ...newEntry,
      studentName: student?.name || '',
      subjectName: subject?.name || '',
      totalMarks: subject?.totalMarks || 0,
      passMarks: subject?.passMarks || 0
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'নম্বর সংরক্ষণ করতে ব্যর্থ হয়েছে।' });
  }
});

// PUT update mark entry (obtainedMarks)
router.put('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const { obtainedMarks } = req.body ?? {};

    const existing = await db.getMarkEntryById(id, userId);
    if (!existing || existing.projectId !== projectId) {
      return res.status(404).json({ error: 'নম্বর এন্ট্রি পাওয়া যায়নি।' });
    }

    if (
      obtainedMarks === undefined ||
      obtainedMarks === null ||
      obtainedMarks === '' ||
      (typeof obtainedMarks !== 'number' && typeof obtainedMarks !== 'string')
    ) {
      return res.status(400).json({ error: 'প্রাপ্ত নম্বর অবশ্যই দিতে হবে।' });
    }

    const marksNum = typeof obtainedMarks === 'string' && !obtainedMarks.trim() ? NaN : Number(obtainedMarks);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      return res.status(400).json({ error: 'প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।' });
    }

    const updated = await db.updateMarkEntry(id, userId, marksNum);
    if (!updated) {
      return res.status(404).json({ error: 'নম্বর এন্ট্রি পাওয়া যায়নি।' });
    }

    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'নম্বর আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

// DELETE mark entry
router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const existing = await db.getMarkEntryById(id, userId);
    if (!existing || existing.projectId !== projectId) {
      return res.status(404).json({ error: 'নম্বর এন্ট্রি পাওয়া যায়নি।' });
    }
    const success = await db.deleteMarkEntry(id, userId);
    if (!success) {
      return res.status(404).json({ error: 'নম্বর এন্ট্রি পাওয়া যায়নি।' });
    }
    res.json({ message: 'নম্বর এন্ট্রি সফলভাবে মুছে ফেলা হয়েছে।' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'নম্বর মুছতে সমস্যা হয়েছে।' });
  }
});

export default router;
