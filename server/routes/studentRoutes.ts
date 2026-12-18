import { Router, Response } from 'express';
import { db } from '../db';
import { AuthenticatedRequest } from '../middleware/auth';

const router = Router({ mergeParams: true });

// GET all students for project
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const { search } = req.query;
    let students = await db.getStudents(projectId, userId);

    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      students = students.filter(
        s =>
          s.name.toLowerCase().includes(q) ||
          (s.rollNo || '').toLowerCase().includes(q) ||
          (s.studentCode || '').toLowerCase().includes(q)
      );
    }

    res.json(students);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'শিক্ষার্থী তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

// GET single student
router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const student = await db.getStudentById(id, userId);
    if (!student || student.projectId !== projectId) {
      return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' });
    }
    res.json(student);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'শিক্ষার্থীর তথ্য লোড করতে ব্যর্থ হয়েছে।' });
  }
});

// Helper to validate direct subjectMarks payload against project subjects
function validateSubjectMarksPayload(
  subjectMarks: unknown,
  subjects: { _id: string; name: string; totalMarks: number }[]
): { error?: string; marks: { subjectId: string; obtainedMarks: number }[] } {
  if (subjectMarks === undefined || subjectMarks === null) {
    return { marks: [] };
  }
  if (!Array.isArray(subjectMarks)) {
    return { error: 'বিষয়ভিত্তিক নম্বরের তথ্য সঠিক নয়।', marks: [] };
  }

  const subjectMap = new Map(subjects.map(s => [s._id, s]));
  const seen = new Set<string>();
  const cleanMarks: { subjectId: string; obtainedMarks: number }[] = [];

  for (const item of subjectMarks) {
    if (!item || typeof item.subjectId !== 'string') {
      return { error: 'অবৈধ বিষয় আইডি প্রদান করা হয়েছে।', marks: [] };
    }
    const sub = subjectMap.get(item.subjectId);
    if (!sub) {
      return { error: 'অবৈধ বিষয় আইডি প্রদান করা হয়েছে।', marks: [] };
    }
    if (seen.has(item.subjectId)) {
      return { error: 'একই বিষয়ের জন্য একাধিক নম্বর দেওয়া যাবে না।', marks: [] };
    }
    seen.add(item.subjectId);

    const rawVal = item.obtainedMarks;
    if (rawVal === '' || rawVal === null || rawVal === undefined) {
      continue;
    }
    const marksNum = Number(rawVal);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      return { error: `"${sub.name}" বিষয়ের প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।`, marks: [] };
    }
    if (marksNum > sub.totalMarks) {
      return { error: `"${sub.name}" বিষয়ের প্রাপ্ত নম্বর পূর্ণমান (${sub.totalMarks})-এর বেশি হতে পারবে না।`, marks: [] };
    }
    cleanMarks.push({ subjectId: item.subjectId, obtainedMarks: marksNum });
  }

  return { marks: cleanMarks };
}

// POST create student
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId } = req.params;
    const { name, subjectCodes, subjectMarks, totalAttendance, rollNo, studentCode } = req.body ?? {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'শিক্ষার্থীর নাম অবশ্যই দিতে হবে।' });
    }

    const project = await db.getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ error: 'প্রজেক্ট পাওয়া যায়নি।' });
    }

    const attendanceNum =
      totalAttendance === undefined || totalAttendance === null || totalAttendance === ''
        ? 0
        : Number(totalAttendance);
    if (!Number.isInteger(attendanceNum) || attendanceNum < 0) {
      return res.status(400).json({ error: 'মোট উপস্থিতি একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।' });
    }

    if (attendanceNum > project.totalWorkingDays) {
      return res.status(400).json({
        error: `শিক্ষার্থীর মোট উপস্থিতি প্রজেক্টের মোট কার্যদিবস (${project.totalWorkingDays} দিন)-এর বেশি হতে পারবে না।`
      });
    }

    const currentSubjects = await db.getSubjects(projectId, userId);
    if (currentSubjects.length === 0) {
      return res.status(400).json({ error: 'শিক্ষার্থী যোগ করার আগে অন্তত একটি বিষয় যোগ করুন।' });
    }

    const isDirectMarksMode = project.entryMode === 'direct-marks';
    let sanitizedCodes: { subjectId: string; code: string }[] = [];
    let validatedMarks: { subjectId: string; obtainedMarks: number }[] = [];

    if (isDirectMarksMode) {
      const marksCheck = validateSubjectMarksPayload(subjectMarks, currentSubjects);
      if (marksCheck.error) {
        return res.status(400).json({ error: marksCheck.error });
      }
      validatedMarks = marksCheck.marks;

      if (Array.isArray(subjectCodes)) {
        sanitizedCodes = subjectCodes
          .filter((sc: any) => sc && typeof sc.subjectId === 'string' && typeof sc.code === 'string' && sc.code.trim())
          .map((sc: any) => ({ subjectId: sc.subjectId, code: sc.code }));
      }
    } else {
      if (!Array.isArray(subjectCodes)) {
        return res.status(400).json({ error: 'প্রতিটি বিষয়ের খাতার কোড প্রদান করতে হবে।' });
      }

      sanitizedCodes = subjectCodes
        .filter((sc: any) => sc && typeof sc.subjectId === 'string' && typeof sc.code === 'string')
        .map((sc: any) => ({ subjectId: sc.subjectId, code: sc.code }));

      const seenSubjectIds = new Set<string>();
      for (const sc of sanitizedCodes) {
        if (seenSubjectIds.has(sc.subjectId)) {
          return res.status(400).json({ error: 'একই বিষয়ের জন্য একাধিক কোড দেওয়া যাবে না।' });
        }
        seenSubjectIds.add(sc.subjectId);
      }

      sanitizedCodes = sanitizedCodes.filter(sc => sc.code.trim());

      // Verify all compulsory subjects have codes provided (optional subjects can be left blank)
      for (const sub of currentSubjects) {
        if (sub.isCompulsoryPass === false) continue;
        const found = sanitizedCodes.find(sc => sc.subjectId === sub._id && sc.code.trim());
        if (!found) {
          return res.status(400).json({ error: `"${sub.name}" বিষয়ের খাতার কোড দেওয়া আবশ্যক।` });
        }
      }
    }

    const newStudent = await db.createStudent(projectId, userId, name, sanitizedCodes, attendanceNum, {
      rollNo: typeof rollNo === 'string' ? rollNo : '',
      studentCode: typeof studentCode === 'string' ? studentCode : ''
    });

    if (isDirectMarksMode && validatedMarks.length > 0) {
      await db.syncStudentDirectMarks(projectId, userId, newStudent._id, validatedMarks);
    }

    res.status(201).json(newStudent);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'শিক্ষার্থী তৈরি করতে ব্যর্থ হয়েছে।' });
  }
});

// PUT update student
router.put('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const { name, subjectCodes, subjectMarks, totalAttendance, rollNo, studentCode } = req.body ?? {};

    const existing = await db.getStudentById(id, userId);
    if (!existing || existing.projectId !== projectId) {
      return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' });
    }

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'শিক্ষার্থীর নাম অবশ্যই দিতে হবে।' });
    }

    const project = await db.getProjectById(projectId, userId);
    if (!project) {
      return res.status(404).json({ error: 'প্রজেক্ট পাওয়া যায়নি।' });
    }

    const attendanceNum =
      totalAttendance === undefined || totalAttendance === null || totalAttendance === ''
        ? 0
        : Number(totalAttendance);
    if (!Number.isInteger(attendanceNum) || attendanceNum < 0) {
      return res.status(400).json({ error: 'মোট উপস্থিতি একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।' });
    }

    if (attendanceNum > project.totalWorkingDays) {
      return res.status(400).json({
        error: `শিক্ষার্থীর মোট উপস্থিতি প্রজেক্টের মোট কার্যদিবস (${project.totalWorkingDays} দিন)-এর বেশি হতে পারবে না।`
      });
    }

    const currentSubjects = await db.getSubjects(projectId, userId);
    const isDirectMarksMode = project.entryMode === 'direct-marks';
    let sanitizedCodes: { subjectId: string; code: string }[] = [];
    let shouldSyncMarks = false;
    let validatedMarks: { subjectId: string; obtainedMarks: number }[] = [];

    if (isDirectMarksMode) {
      if (subjectMarks !== undefined) {
        const marksCheck = validateSubjectMarksPayload(subjectMarks, currentSubjects);
        if (marksCheck.error) {
          return res.status(400).json({ error: marksCheck.error });
        }
        validatedMarks = marksCheck.marks;
        shouldSyncMarks = true;
      }

      if (Array.isArray(subjectCodes) && subjectCodes.length > 0) {
        sanitizedCodes = subjectCodes
          .filter((sc: any) => sc && typeof sc.subjectId === 'string' && typeof sc.code === 'string' && sc.code.trim())
          .map((sc: any) => ({ subjectId: sc.subjectId, code: sc.code }));
      } else {
        // Preserve any previously entered kata codes if user switches modes later
        sanitizedCodes = existing.subjectCodes || [];
      }
    } else {
      if (!Array.isArray(subjectCodes)) {
        return res.status(400).json({ error: 'প্রতিটি বিষয়ের খাতার কোড প্রদান করতে হবে।' });
      }

      sanitizedCodes = subjectCodes
        .filter((sc: any) => sc && typeof sc.subjectId === 'string' && typeof sc.code === 'string')
        .map((sc: any) => ({ subjectId: sc.subjectId, code: sc.code }));

      const seenSubjectIds = new Set<string>();
      for (const sc of sanitizedCodes) {
        if (seenSubjectIds.has(sc.subjectId)) {
          return res.status(400).json({ error: 'একই বিষয়ের জন্য একাধিক কোড দেওয়া যাবে না।' });
        }
        seenSubjectIds.add(sc.subjectId);
      }

      sanitizedCodes = sanitizedCodes.filter(sc => sc.code.trim());

      for (const sub of currentSubjects) {
        if (sub.isCompulsoryPass === false) continue;
        const found = sanitizedCodes.find(sc => sc.subjectId === sub._id && sc.code.trim());
        if (!found) {
          return res.status(400).json({ error: `"${sub.name}" বিষয়ের খাতার কোড দেওয়া আবশ্যক।` });
        }
      }
    }

    const updated = await db.updateStudent(id, userId, name, sanitizedCodes, attendanceNum, {
      rollNo: typeof rollNo === 'string' ? rollNo : undefined,
      studentCode: typeof studentCode === 'string' ? studentCode : undefined
    });
    if (!updated) {
      return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' });
    }

    if (isDirectMarksMode && shouldSyncMarks) {
      await db.syncStudentDirectMarks(projectId, userId, id, validatedMarks);
    }

    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'শিক্ষার্থীর তথ্য আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

// DELETE student
router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!._id;
    const { projectId, id } = req.params;
    const existing = await db.getStudentById(id, userId);
    if (!existing || existing.projectId !== projectId) {
      return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' });
    }
    const success = await db.deleteStudent(id, userId);
    if (!success) {
      return res.status(404).json({ error: 'শিক্ষার্থী পাওয়া যায়নি।' });
    }
    res.json({ message: 'শিক্ষার্থী এবং সংশ্লিষ্ট নম্বর এন্ট্রি সফলভাবে মুছে ফেলা হয়েছে।' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'শিক্ষার্থী মুছতে ব্যর্থ হয়েছে।' });
  }
});

export default router;
