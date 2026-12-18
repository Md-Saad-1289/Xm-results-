import fs from 'fs';
import net from 'net';
import path from 'path';
import mongoose, { Schema, Model, Document, Types } from 'mongoose';
import {
  IUser,
  UserRole,
  UserStatus,
  AdminStats,
  AdminUserSummary,
  AdminUserProjectDetail,
  ProjectEntryMode,
  IProject,
  ISubject,
  IStudent,
  IMarkEntry
} from './types';

// --- Mongoose Schema & Model Definitions ---
interface UserDoc extends Document {
  _id: Types.ObjectId;
  name: string;
  mobileNo: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

interface ProjectDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  totalWorkingDays: number;
  entryMode: ProjectEntryMode;
  instituteName: string;
  examName: string;
  className: string;
  sectionName: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectMetaUpdate {
  entryMode?: ProjectEntryMode;
  instituteName?: string;
  examName?: string;
  className?: string;
  sectionName?: string;
}

interface SubjectDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  name: string;
  totalMarks: number;
  passMarks: number;
  isCompulsoryPass: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StudentDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  name: string;
  rollNo: string;
  studentCode: string;
  totalAttendance: number;
  subjectCodes: {
    subjectId: Types.ObjectId;
    code: string;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

interface MarkEntryDoc extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  studentId: Types.ObjectId;
  subjectId: Types.ObjectId;
  kataCode: string;
  obtainedMarks: number;
  createdAt: Date;
  updatedAt: Date;
}

export const UserMongooseSchema = new Schema<UserDoc>({
  name: { type: String, required: true, trim: true },
  mobileNo: { type: String, required: true, unique: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  status: { type: String, enum: ['active', 'blocked'], default: 'active' },
  tokenVersion: { type: Number, default: 0 },
}, { timestamps: true });

export const ProjectMongooseSchema = new Schema<ProjectDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  totalWorkingDays: { type: Number, required: true, min: 0 },
  entryMode: { type: String, enum: ['kata-code', 'direct-marks'], default: 'kata-code' },
  instituteName: { type: String, default: '', trim: true },
  examName: { type: String, default: '', trim: true },
  className: { type: String, default: '', trim: true },
  sectionName: { type: String, default: '', trim: true },
}, { timestamps: true });

export const SubjectMongooseSchema = new Schema<SubjectDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  name: { type: String, required: true, trim: true },
  totalMarks: { type: Number, required: true, min: 1 },
  passMarks: { type: Number, required: true, min: 0 },
  isCompulsoryPass: { type: Boolean, default: true },
}, { timestamps: true });

export const StudentMongooseSchema = new Schema<StudentDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  name: { type: String, required: true, trim: true },
  rollNo: { type: String, default: '', trim: true },
  studentCode: { type: String, default: '', trim: true },
  totalAttendance: { type: Number, required: true, default: 0, min: 0 },
  subjectCodes: [{
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    code: { type: String, required: true, trim: true }
  }],
}, { timestamps: true });

export const MarkEntryMongooseSchema = new Schema<MarkEntryDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
  subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
  kataCode: { type: String, default: '', trim: true },
  obtainedMarks: { type: Number, required: true, min: 0 },
}, { timestamps: true });

MarkEntryMongooseSchema.index({ projectId: 1, studentId: 1, subjectId: 1 }, { unique: true });

export const UserModel: Model<UserDoc> =
  mongoose.models.User || mongoose.model<UserDoc>('User', UserMongooseSchema);
export const ProjectModel: Model<ProjectDoc> =
  mongoose.models.Project || mongoose.model<ProjectDoc>('Project', ProjectMongooseSchema);
export const SubjectModel: Model<SubjectDoc> =
  mongoose.models.Subject || mongoose.model<SubjectDoc>('Subject', SubjectMongooseSchema);
export const StudentModel: Model<StudentDoc> =
  mongoose.models.Student || mongoose.model<StudentDoc>('Student', StudentMongooseSchema);
export const MarkEntryModel: Model<MarkEntryDoc> =
  mongoose.models.MarkEntry || mongoose.model<MarkEntryDoc>('MarkEntry', MarkEntryMongooseSchema);

export interface IDatabaseAdapter {
  // Users
  getUserById(id: string): Promise<IUser | null>;
  getUserByMobileNo(mobileNo: string): Promise<IUser | null>;
  createUser(name: string, mobileNo: string, passwordHash: string, role?: UserRole): Promise<IUser>;
  countAdmins(): Promise<number>;
  updateUserStatus(id: string, status: UserStatus): Promise<IUser | null>;
  updateUserRole(id: string, role: UserRole): Promise<IUser | null>;
  updateUserPasswordHash(id: string, passwordHash: string): Promise<boolean>;
  deleteUserAndData(id: string): Promise<boolean>;
  getAdminOverview(): Promise<{ stats: AdminStats; users: AdminUserSummary[] }>;
  getAdminUserProjects(userId: string): Promise<AdminUserProjectDetail[]>;

  // Projects (scoped by userId)
  getProjects(userId: string): Promise<IProject[]>;
  getProjectById(id: string, userId: string): Promise<IProject | null>;
  createProject(userId: string, name: string, totalWorkingDays: number, meta?: ProjectMetaUpdate): Promise<IProject>;
  updateProject(id: string, userId: string, name: string, totalWorkingDays: number, meta?: ProjectMetaUpdate): Promise<IProject | null>;
  updateProjectEntryMode(id: string, userId: string, entryMode: ProjectEntryMode): Promise<IProject | null>;
  deleteProject(id: string, userId: string): Promise<boolean>;

  // Subjects (scoped by userId & projectId)
  getSubjects(projectId: string, userId: string): Promise<ISubject[]>;
  getSubjectById(id: string, userId: string): Promise<ISubject | null>;
  createSubject(projectId: string, userId: string, name: string, totalMarks: number, passMarks: number, isCompulsoryPass?: boolean): Promise<ISubject>;
  updateSubject(id: string, userId: string, name: string, totalMarks: number, passMarks: number, isCompulsoryPass?: boolean): Promise<ISubject | null>;
  deleteSubject(id: string, userId: string): Promise<{ success: boolean; marksCount: number }>;

  // Students (scoped by userId & projectId)
  getStudents(projectId: string, userId: string): Promise<IStudent[]>;
  getStudentById(id: string, userId: string): Promise<IStudent | null>;
  createStudent(
    projectId: string,
    userId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance?: number,
    meta?: { rollNo?: string; studentCode?: string }
  ): Promise<IStudent>;
  updateStudent(
    id: string,
    userId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance?: number,
    meta?: { rollNo?: string; studentCode?: string }
  ): Promise<IStudent | null>;
  deleteStudent(id: string, userId: string): Promise<boolean>;
  syncStudentDirectMarks(
    projectId: string,
    userId: string,
    studentId: string,
    subjectMarks: { subjectId: string; obtainedMarks: number }[]
  ): Promise<void>;

  // Kata Code & Mark Entries (scoped by userId & projectId)
  identifyKataCode(projectId: string, userId: string, code: string): Promise<{
    student: IStudent;
    subject: ISubject;
    isAlreadyEntered: boolean;
    existingMark?: IMarkEntry;
  } | null>;

  getMarkEntries(projectId: string, userId: string): Promise<IMarkEntry[]>;
  getMarkEntryById(id: string, userId: string): Promise<IMarkEntry | null>;
  createMarkEntry(projectId: string, userId: string, kataCode: string, obtainedMarks: number): Promise<IMarkEntry>;
  updateMarkEntry(id: string, userId: string, obtainedMarks: number): Promise<IMarkEntry | null>;
  deleteMarkEntry(id: string, userId: string): Promise<boolean>;

  getProjectOverview(projectId: string, userId: string): Promise<{
    projectName: string;
    totalWorkingDays: number;
    entryMode: ProjectEntryMode;
    instituteName: string;
    examName: string;
    className: string;
    sectionName: string;
    totalSubjects: number;
    totalStudents: number;
    totalMarkEntries: number;
  } | null>;
}

// ============================================================
// 1. Primary MongoDB + Mongoose Database Implementation
// ============================================================
function safeIdString(value: unknown): string {
  if (!value) return '';
  try {
    return String(value);
  } catch {
    return '';
  }
}

function safeIsoDate(value: unknown): string {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

function mapUser(doc: UserDoc): IUser {
  return {
    _id: safeIdString(doc._id),
    name: doc.name,
    mobileNo: doc.mobileNo,
    passwordHash: doc.passwordHash,
    role: doc.role === 'admin' ? 'admin' : 'user',
    status: doc.status === 'blocked' ? 'blocked' : 'active',
    tokenVersion: typeof doc.tokenVersion === 'number' ? doc.tokenVersion : 0,
    createdAt: safeIsoDate(doc.createdAt),
    updatedAt: safeIsoDate(doc.updatedAt)
  };
}

function mapProject(doc: ProjectDoc): IProject {
  return {
    _id: safeIdString(doc._id),
    userId: safeIdString(doc.userId),
    name: doc.name,
    totalWorkingDays: doc.totalWorkingDays,
    entryMode: doc.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code',
    instituteName: doc.instituteName || '',
    examName: doc.examName || '',
    className: doc.className || '',
    sectionName: doc.sectionName || '',
    createdAt: safeIsoDate(doc.createdAt),
    updatedAt: safeIsoDate(doc.updatedAt)
  };
}

function mapSubject(doc: SubjectDoc): ISubject {
  return {
    _id: safeIdString(doc._id),
    userId: safeIdString(doc.userId),
    projectId: safeIdString(doc.projectId),
    name: doc.name,
    totalMarks: doc.totalMarks,
    passMarks: doc.passMarks,
    isCompulsoryPass: doc.isCompulsoryPass !== false,
    createdAt: safeIsoDate(doc.createdAt),
    updatedAt: safeIsoDate(doc.updatedAt)
  };
}

function mapStudent(doc: StudentDoc): IStudent {
  return {
    _id: safeIdString(doc._id),
    userId: safeIdString(doc.userId),
    projectId: safeIdString(doc.projectId),
    name: doc.name,
    rollNo: doc.rollNo || '',
    studentCode: doc.studentCode || '',
    totalAttendance: Number(doc.totalAttendance ?? 0),
    subjectCodes: (doc.subjectCodes || []).map(sc => ({
      subjectId: safeIdString(sc?.subjectId),
      code: sc?.code || ''
    })),
    createdAt: safeIsoDate(doc.createdAt),
    updatedAt: safeIsoDate(doc.updatedAt)
  };
}

function mapMarkEntry(doc: MarkEntryDoc): IMarkEntry {
  return {
    _id: safeIdString(doc._id),
    userId: safeIdString(doc.userId),
    projectId: safeIdString(doc.projectId),
    studentId: safeIdString(doc.studentId),
    subjectId: safeIdString(doc.subjectId),
    kataCode: doc.kataCode || '',
    obtainedMarks: doc.obtainedMarks,
    createdAt: safeIsoDate(doc.createdAt),
    updatedAt: safeIsoDate(doc.updatedAt)
  };
}

class MongoDatabase implements IDatabaseAdapter {
  private isValidId(id: string): boolean {
    return mongoose.Types.ObjectId.isValid(id);
  }

  // --- USERS ---
  async getUserById(id: string): Promise<IUser | null> {
    if (!this.isValidId(id)) return null;
    const doc = await UserModel.findById(id);
    return doc ? mapUser(doc) : null;
  }

  async getUserByMobileNo(mobileNo: string): Promise<IUser | null> {
    const doc = await UserModel.findOne({ mobileNo });
    return doc ? mapUser(doc) : null;
  }

  async createUser(name: string, mobileNo: string, passwordHash: string, role: UserRole = 'user'): Promise<IUser> {
    try {
      const doc = await UserModel.create({
        name: name.trim(),
        mobileNo: mobileNo.trim(),
        passwordHash,
        role: role === 'admin' ? 'admin' : 'user',
        status: 'active',
        tokenVersion: 0
      });
      return mapUser(doc);
    } catch (err: any) {
      if (err?.code === 11000) {
        throw new Error('এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি একাউন্ট তৈরি করা আছে।');
      }
      throw err;
    }
  }

  async countAdmins(): Promise<number> {
    return UserModel.countDocuments({ role: 'admin' });
  }

  async updateUserStatus(id: string, status: UserStatus): Promise<IUser | null> {
    if (!this.isValidId(id)) return null;
    const nextStatus = status === 'blocked' ? 'blocked' : 'active';
    const update: Record<string, any> = { status: nextStatus };
    if (nextStatus === 'blocked') {
      update.$inc = { tokenVersion: 1 };
    }
    const updated = await UserModel.findByIdAndUpdate(
      id,
      update,
      { new: true }
    );
    return updated ? mapUser(updated) : null;
  }

  async updateUserRole(id: string, role: UserRole): Promise<IUser | null> {
    if (!this.isValidId(id)) return null;
    const updated = await UserModel.findByIdAndUpdate(
      id,
      {
        role: role === 'admin' ? 'admin' : 'user',
        $inc: { tokenVersion: 1 }
      },
      { new: true }
    );
    return updated ? mapUser(updated) : null;
  }

  async updateUserPasswordHash(id: string, passwordHash: string): Promise<boolean> {
    if (!this.isValidId(id)) return false;
    const updated = await UserModel.findByIdAndUpdate(
      id,
      {
        passwordHash,
        $inc: { tokenVersion: 1 }
      }
    );
    return !!updated;
  }

  async deleteUserAndData(id: string): Promise<boolean> {
    if (!this.isValidId(id)) return false;
    const deleted = await UserModel.findByIdAndDelete(id);
    if (!deleted) return false;
    await Promise.all([
      ProjectModel.deleteMany({ userId: id }),
      SubjectModel.deleteMany({ userId: id }),
      StudentModel.deleteMany({ userId: id }),
      MarkEntryModel.deleteMany({ userId: id })
    ]);
    return true;
  }

  async getAdminOverview(): Promise<{ stats: AdminStats; users: AdminUserSummary[] }> {
    const [users, projects, totalSubjects, students, totalMarkEntries] = await Promise.all([
      UserModel.find().sort({ createdAt: -1 }),
      ProjectModel.find({}, { userId: 1 }),
      SubjectModel.countDocuments(),
      StudentModel.find({}, { userId: 1 }),
      MarkEntryModel.countDocuments()
    ]);

    const projectCountByUser = new Map<string, number>();
    for (const p of projects) {
      const uid = safeIdString(p.userId);
      if (uid) {
        projectCountByUser.set(uid, (projectCountByUser.get(uid) || 0) + 1);
      }
    }

    const studentCountByUser = new Map<string, number>();
    for (const s of students) {
      const uid = safeIdString(s.userId);
      if (uid) {
        studentCountByUser.set(uid, (studentCountByUser.get(uid) || 0) + 1);
      }
    }

    const mappedUsers: AdminUserSummary[] = users.map(u => {
      const mapped = mapUser(u);
      return {
        _id: mapped._id,
        name: mapped.name,
        mobileNo: mapped.mobileNo,
        role: mapped.role,
        status: mapped.status,
        projectCount: projectCountByUser.get(mapped._id) || 0,
        studentCount: studentCountByUser.get(mapped._id) || 0,
        createdAt: mapped.createdAt,
        updatedAt: mapped.updatedAt
      };
    });

    const stats: AdminStats = {
      totalUsers: mappedUsers.length,
      activeUsers: mappedUsers.filter(u => u.status === 'active').length,
      blockedUsers: mappedUsers.filter(u => u.status === 'blocked').length,
      adminUsers: mappedUsers.filter(u => u.role === 'admin').length,
      totalProjects: projects.length,
      totalSubjects,
      totalStudents: students.length,
      totalMarkEntries
    };

    return { stats, users: mappedUsers };
  }

  async getAdminUserProjects(userId: string): Promise<AdminUserProjectDetail[]> {
    if (!this.isValidId(userId)) return [];
    const [projects, subjects, students, markEntries] = await Promise.all([
      ProjectModel.find({ userId }).sort({ createdAt: -1 }),
      SubjectModel.find({ userId }, { projectId: 1 }),
      StudentModel.find({ userId }, { projectId: 1 }),
      MarkEntryModel.find({ userId }, { projectId: 1 })
    ]);

    const subCount = new Map<string, number>();
    for (const s of subjects) {
      const pid = safeIdString(s.projectId);
      if (pid) subCount.set(pid, (subCount.get(pid) || 0) + 1);
    }
    const stuCount = new Map<string, number>();
    for (const s of students) {
      const pid = safeIdString(s.projectId);
      if (pid) stuCount.set(pid, (stuCount.get(pid) || 0) + 1);
    }
    const markCount = new Map<string, number>();
    for (const m of markEntries) {
      const pid = safeIdString(m.projectId);
      if (pid) markCount.set(pid, (markCount.get(pid) || 0) + 1);
    }

    return projects.map(p => {
      const pid = safeIdString(p._id);
      return {
        _id: pid,
        name: p.name,
        totalWorkingDays: p.totalWorkingDays,
        instituteName: p.instituteName || '',
        examName: p.examName || '',
        className: p.className || '',
        sectionName: p.sectionName || '',
        subjectCount: subCount.get(pid) || 0,
        studentCount: stuCount.get(pid) || 0,
        markEntryCount: markCount.get(pid) || 0,
        createdAt: safeIsoDate(p.createdAt)
      };
    });
  }

  // --- PROJECTS ---
  async getProjects(userId: string): Promise<IProject[]> {
    if (!this.isValidId(userId)) return [];
    const docs = await ProjectModel.find({ userId }).sort({ createdAt: -1 });
    return docs.map(mapProject);
  }

  async getProjectById(id: string, userId: string): Promise<IProject | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const doc = await ProjectModel.findOne({ _id: id, userId });
    return doc ? mapProject(doc) : null;
  }

  async createProject(userId: string, name: string, totalWorkingDays: number, meta?: ProjectMetaUpdate): Promise<IProject> {
    if (!this.isValidId(userId)) throw new Error('অবৈধ ব্যবহারকারী।');
    const workingDays = Number(totalWorkingDays);
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      throw new Error('মোট কার্যদিবস একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    const doc = await ProjectModel.create({
      userId,
      name: name.trim(),
      totalWorkingDays: workingDays,
      entryMode: meta?.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code',
      instituteName: (meta?.instituteName || '').trim(),
      examName: (meta?.examName || '').trim(),
      className: (meta?.className || '').trim(),
      sectionName: (meta?.sectionName || '').trim()
    });
    return mapProject(doc);
  }

  async updateProject(id: string, userId: string, name: string, totalWorkingDays: number, meta?: ProjectMetaUpdate): Promise<IProject | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const existing = await ProjectModel.findOne({ _id: id, userId });
    if (!existing) return null;

    const workingDays = Number(totalWorkingDays);
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      throw new Error('মোট কার্যদিবস একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }

    const students = await StudentModel.find({ projectId: id, userId }, { totalAttendance: 1 });
    const maxAttendance = students.reduce((max, s) => Math.max(max, Number(s.totalAttendance ?? 0)), 0);
    if (workingDays < maxAttendance) {
      throw new Error(`মোট কার্যদিবস বিদ্যমান শিক্ষার্থীর সর্বোচ্চ উপস্থিতি (${maxAttendance} দিন)-এর কম হতে পারবে না।`);
    }

    const updateFields: Record<string, any> = {
      name: name.trim(),
      totalWorkingDays: workingDays
    };
    if (meta) {
      if (meta.entryMode === 'kata-code' || meta.entryMode === 'direct-marks') {
        updateFields.entryMode = meta.entryMode;
      }
      if (meta.instituteName !== undefined) updateFields.instituteName = meta.instituteName.trim();
      if (meta.examName !== undefined) updateFields.examName = meta.examName.trim();
      if (meta.className !== undefined) updateFields.className = meta.className.trim();
      if (meta.sectionName !== undefined) updateFields.sectionName = meta.sectionName.trim();
    }

    const updated = await ProjectModel.findOneAndUpdate(
      { _id: id, userId },
      updateFields,
      { new: true, runValidators: true }
    );
    return updated ? mapProject(updated) : null;
  }

  async updateProjectEntryMode(id: string, userId: string, entryMode: ProjectEntryMode): Promise<IProject | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const updated = await ProjectModel.findOneAndUpdate(
      { _id: id, userId },
      { entryMode: entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code' },
      { new: true, runValidators: true }
    );
    return updated ? mapProject(updated) : null;
  }

  async deleteProject(id: string, userId: string): Promise<boolean> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return false;
    const deleted = await ProjectModel.findOneAndDelete({ _id: id, userId });
    if (!deleted) return false;
    await Promise.all([
      SubjectModel.deleteMany({ projectId: id, userId }),
      StudentModel.deleteMany({ projectId: id, userId }),
      MarkEntryModel.deleteMany({ projectId: id, userId })
    ]);
    return true;
  }

  // --- SUBJECTS ---
  async getSubjects(projectId: string, userId: string): Promise<ISubject[]> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) return [];
    const docs = await SubjectModel.find({ projectId, userId }).sort({ createdAt: 1 });
    return docs.map(mapSubject);
  }

  async getSubjectById(id: string, userId: string): Promise<ISubject | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const doc = await SubjectModel.findOne({ _id: id, userId });
    return doc ? mapSubject(doc) : null;
  }

  async createSubject(
    projectId: string,
    userId: string,
    name: string,
    totalMarks: number,
    passMarks: number,
    isCompulsoryPass: boolean = true
  ): Promise<ISubject> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) throw new Error('অবৈধ প্রজেক্ট আইডি।');
    const projectExists = await ProjectModel.exists({ _id: projectId, userId });
    if (!projectExists) {
      throw new Error('প্রজেক্ট পাওয়া যায়নি।');
    }

    const trimmedName = name.trim();
    const existing = await SubjectModel.find({ projectId, userId });
    const duplicate = existing.some(s => s.name.toLowerCase() === trimmedName.toLowerCase());
    if (duplicate) {
      throw new Error('এই প্রজেক্টে এই বিষয়ের নাম ইতিমধ্যে রয়েছে।');
    }

    const doc = await SubjectModel.create({
      userId,
      projectId,
      name: trimmedName,
      totalMarks: Number(totalMarks),
      passMarks: Number(passMarks),
      isCompulsoryPass: isCompulsoryPass !== false
    });
    return mapSubject(doc);
  }

  async updateSubject(
    id: string,
    userId: string,
    name: string,
    totalMarks: number,
    passMarks: number,
    isCompulsoryPass?: boolean
  ): Promise<ISubject | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const subject = await SubjectModel.findOne({ _id: id, userId });
    if (!subject) return null;

    const trimmedName = name.trim();
    const others = await SubjectModel.find({ projectId: subject.projectId, userId, _id: { $ne: id } });
    const duplicate = others.some(s => s.name.toLowerCase() === trimmedName.toLowerCase());
    if (duplicate) {
      throw new Error('এই প্রজেক্টে এই বিষয়ের নাম ইতিমধ্যে রয়েছে।');
    }

    const tMarks = Number(totalMarks);
    const existingMarks = await MarkEntryModel.find({ subjectId: id, userId }, { obtainedMarks: 1 });
    const maxObtained = existingMarks.reduce((max, m) => Math.max(max, Number(m.obtainedMarks ?? 0)), 0);
    if (existingMarks.length > 0 && tMarks < maxObtained) {
      throw new Error(`এই বিষয়ের পূর্ণমান বিদ্যমান সর্বোচ্চ প্রাপ্ত নম্বর (${maxObtained})-এর কম হতে পারবে না।`);
    }

    subject.name = trimmedName;
    subject.totalMarks = tMarks;
    subject.passMarks = Number(passMarks);
    if (isCompulsoryPass !== undefined) {
      subject.isCompulsoryPass = isCompulsoryPass !== false;
    }
    await subject.save();
    return mapSubject(subject);
  }

  async deleteSubject(id: string, userId: string): Promise<{ success: boolean; marksCount: number }> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return { success: false, marksCount: 0 };
    const subject = await SubjectModel.findOne({ _id: id, userId });
    if (!subject) return { success: false, marksCount: 0 };

    const marksCount = await MarkEntryModel.countDocuments({ subjectId: id, userId });
    await Promise.all([
      MarkEntryModel.deleteMany({ subjectId: id, userId }),
      StudentModel.updateMany(
        { projectId: subject.projectId, userId },
        { $pull: { subjectCodes: { subjectId: new Types.ObjectId(id) } } }
      ),
      SubjectModel.findOneAndDelete({ _id: id, userId })
    ]);
    return { success: true, marksCount };
  }

  // --- STUDENTS ---
  async getStudents(projectId: string, userId: string): Promise<IStudent[]> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) return [];
    const docs = await StudentModel.find({ projectId, userId }).sort({ createdAt: 1 });
    return docs.map(mapStudent);
  }

  async getStudentById(id: string, userId: string): Promise<IStudent | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const doc = await StudentModel.findOne({ _id: id, userId });
    return doc ? mapStudent(doc) : null;
  }

  private async validateCodeUniqueness(
    projectId: string,
    userId: string,
    subjectCodes: { subjectId: string; code: string }[],
    excludeStudentId?: string
  ): Promise<{ isUnique: boolean; duplicateCode?: string }> {
    const normalizedCodes = new Set<string>();
    for (const sc of subjectCodes) {
      const codeUpper = sc.code.trim().toUpperCase();
      if (!codeUpper) continue;
      if (normalizedCodes.has(codeUpper)) {
        return { isUnique: false, duplicateCode: sc.code.trim() };
      }
      normalizedCodes.add(codeUpper);
    }

    const query: any = { projectId, userId };
    if (excludeStudentId && this.isValidId(excludeStudentId)) {
      query._id = { $ne: excludeStudentId };
    }
    const existingStudents = await StudentModel.find(query);
    for (const student of existingStudents) {
      for (const sc of student.subjectCodes) {
        const existingCodeUpper = sc.code.trim().toUpperCase();
        if (normalizedCodes.has(existingCodeUpper)) {
          return { isUnique: false, duplicateCode: sc.code.trim() };
        }
      }
    }

    return { isUnique: true };
  }

  async createStudent(
    projectId: string,
    userId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance: number = 0,
    meta?: { rollNo?: string; studentCode?: string }
  ): Promise<IStudent> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) throw new Error('অবৈধ প্রজেক্ট আইডি।');
    const project = await ProjectModel.findOne({ _id: projectId, userId });
    if (!project) throw new Error('প্রজেক্ট পাওয়া যায়নি।');

    const attendanceNum = Number(totalAttendance ?? 0);
    if (!Number.isInteger(attendanceNum) || attendanceNum < 0) {
      throw new Error('মোট উপস্থিতি একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    if (attendanceNum > project.totalWorkingDays) {
      throw new Error(`শিক্ষার্থীর মোট উপস্থিতি প্রজেক্টের মোট কার্যদিবস (${project.totalWorkingDays} দিন)-এর বেশি হতে পারবে না।`);
    }

    const projectSubjects = await SubjectModel.find({ projectId, userId }, { _id: 1 });
    const validSubjectIds = new Set(projectSubjects.map(s => s._id.toString()));

    const seenSubjectIds = new Set<string>();
    const cleanCodes = subjectCodes.map(sc => {
      if (!this.isValidId(sc.subjectId) || !validSubjectIds.has(sc.subjectId)) {
        throw new Error('অবৈধ বিষয় আইডি প্রদান করা হয়েছে।');
      }
      if (seenSubjectIds.has(sc.subjectId)) {
        throw new Error('একই বিষয়ের জন্য একাধিক কোড দেওয়া যাবে না।');
      }
      seenSubjectIds.add(sc.subjectId);
      return {
        subjectId: sc.subjectId,
        code: sc.code.trim()
      };
    });

    const check = await this.validateCodeUniqueness(projectId, userId, cleanCodes);
    if (!check.isUnique) {
      throw new Error(`কোড "${check.duplicateCode}" ইতিমধ্যে এই প্রজেক্টের অন্য কোনো শিক্ষার্থী বা বিষয়ে ব্যবহার করা হয়েছে।`);
    }

    const doc = await StudentModel.create({
      userId,
      projectId,
      name: name.trim(),
      rollNo: (meta?.rollNo || '').trim(),
      studentCode: (meta?.studentCode || '').trim(),
      totalAttendance: attendanceNum,
      subjectCodes: cleanCodes.map(sc => ({
        subjectId: new Types.ObjectId(sc.subjectId),
        code: sc.code
      }))
    });
    return mapStudent(doc);
  }

  async updateStudent(
    id: string,
    userId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance: number = 0,
    meta?: { rollNo?: string; studentCode?: string }
  ): Promise<IStudent | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const student = await StudentModel.findOne({ _id: id, userId });
    if (!student) return null;

    const project = await ProjectModel.findOne({ _id: student.projectId, userId });
    if (!project) throw new Error('প্রজেক্ট পাওয়া যায়নি।');

    const attendanceNum = Number(totalAttendance ?? 0);
    if (!Number.isInteger(attendanceNum) || attendanceNum < 0) {
      throw new Error('মোট উপস্থিতি একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    if (attendanceNum > project.totalWorkingDays) {
      throw new Error(`শিক্ষার্থীর মোট উপস্থিতি প্রজেক্টের মোট কার্যদিবস (${project.totalWorkingDays} দিন)-এর বেশি হতে পারবে না।`);
    }

    const projectSubjects = await SubjectModel.find({ projectId: student.projectId, userId }, { _id: 1 });
    const validSubjectIds = new Set(projectSubjects.map(s => s._id.toString()));

    const seenSubjectIds = new Set<string>();
    const cleanCodes = subjectCodes.map(sc => {
      if (!this.isValidId(sc.subjectId) || !validSubjectIds.has(sc.subjectId)) {
        throw new Error('অবৈধ বিষয় আইডি প্রদান করা হয়েছে।');
      }
      if (seenSubjectIds.has(sc.subjectId)) {
        throw new Error('একই বিষয়ের জন্য একাধিক কোড দেওয়া যাবে না।');
      }
      seenSubjectIds.add(sc.subjectId);
      return {
        subjectId: sc.subjectId,
        code: sc.code.trim()
      };
    });

    const check = await this.validateCodeUniqueness(safeIdString(student.projectId), userId, cleanCodes, id);
    if (!check.isUnique) {
      throw new Error(`কোড "${check.duplicateCode}" ইতিমধ্যে এই প্রজেক্টের অন্য কোনো শিক্ষার্থী বা বিষয়ে ব্যবহার করা হয়েছে।`);
    }

    // Update kataCodes in MarkEntryModel if changed
    for (const newSc of cleanCodes) {
      const oldSc = student.subjectCodes.find(o => safeIdString(o?.subjectId) === newSc.subjectId);
      if (oldSc && oldSc.code.trim() !== newSc.code.trim()) {
        await MarkEntryModel.updateMany(
          { studentId: student._id, userId, subjectId: new Types.ObjectId(newSc.subjectId) },
          { $set: { kataCode: newSc.code.trim() } }
        );
      }
    }

    student.name = name.trim();
    if (meta?.rollNo !== undefined) student.rollNo = meta.rollNo.trim();
    if (meta?.studentCode !== undefined) student.studentCode = meta.studentCode.trim();
    student.totalAttendance = attendanceNum;
    student.subjectCodes = cleanCodes.map(sc => ({
      subjectId: new Types.ObjectId(sc.subjectId),
      code: sc.code
    }));
    await student.save();
    return mapStudent(student);
  }

  async deleteStudent(id: string, userId: string): Promise<boolean> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return false;
    const deleted = await StudentModel.findOneAndDelete({ _id: id, userId });
    if (!deleted) return false;
    await MarkEntryModel.deleteMany({ studentId: id, userId });
    return true;
  }

  async syncStudentDirectMarks(
    projectId: string,
    userId: string,
    studentId: string,
    subjectMarks: { subjectId: string; obtainedMarks: number }[]
  ): Promise<void> {
    if (!this.isValidId(projectId) || !this.isValidId(userId) || !this.isValidId(studentId)) {
      throw new Error('অবৈধ তথ্য প্রদান করা হয়েছে।');
    }
    const [student, subjects] = await Promise.all([
      StudentModel.findOne({ _id: studentId, projectId, userId }),
      SubjectModel.find({ projectId, userId })
    ]);
    if (!student) throw new Error('শিক্ষার্থী পাওয়া যায়নি।');

    const subjectMap = new Map(subjects.map(s => [s._id.toString(), s]));
    const incomingMap = new Map<string, number>();

    for (const item of subjectMarks) {
      if (!this.isValidId(item.subjectId) || !subjectMap.has(item.subjectId)) {
        throw new Error('অবৈধ বিষয় আইডি প্রদান করা হয়েছে।');
      }
      if (incomingMap.has(item.subjectId)) {
        throw new Error('একই বিষয়ের জন্য একাধিক নম্বর দেওয়া যাবে না।');
      }
      const sub = subjectMap.get(item.subjectId)!;
      const marksNum = Number(item.obtainedMarks);
      if (!Number.isFinite(marksNum) || marksNum < 0) {
        throw new Error(`"${sub.name}" বিষয়ের প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।`);
      }
      if (marksNum > sub.totalMarks) {
        throw new Error(`"${sub.name}" বিষয়ের প্রাপ্ত নম্বর পূর্ণমান (${sub.totalMarks})-এর বেশি হতে পারবে না।`);
      }
      incomingMap.set(item.subjectId, marksNum);
    }

    const existingEntries = await MarkEntryModel.find({ projectId, userId, studentId });
    const existingBySub = new Map(existingEntries.map(e => [e.subjectId.toString(), e]));

    // Delete marks for subjects omitted from the direct-marks payload
    const toDeleteIds: Types.ObjectId[] = [];
    for (const entry of existingEntries) {
      if (!incomingMap.has(entry.subjectId.toString())) {
        toDeleteIds.push(entry._id);
      }
    }
    if (toDeleteIds.length > 0) {
      await MarkEntryModel.deleteMany({ _id: { $in: toDeleteIds }, userId });
    }

    // Upsert incoming direct marks
    for (const [subId, marksNum] of incomingMap.entries()) {
      const existing = existingBySub.get(subId);
      if (existing) {
        existing.obtainedMarks = marksNum;
        await existing.save();
      } else {
        const codeObj = student.subjectCodes.find(sc => safeIdString(sc?.subjectId) === subId);
        await MarkEntryModel.create({
          userId,
          projectId,
          studentId,
          subjectId: subId,
          kataCode: codeObj?.code?.trim() || '',
          obtainedMarks: marksNum
        });
      }
    }
  }

  // --- KATA CODE IDENTIFICATION ---
  async identifyKataCode(projectId: string, userId: string, code: string): Promise<{
    student: IStudent;
    subject: ISubject;
    isAlreadyEntered: boolean;
    existingMark?: IMarkEntry;
  } | null> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) return null;
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return null;

    const students = await StudentModel.find({ projectId, userId });
    for (const student of students) {
      const match = student.subjectCodes.find(sc => sc.code.trim().toUpperCase() === cleanCode);
      if (match) {
        const subject = await SubjectModel.findOne({ _id: match.subjectId, projectId, userId });
        if (subject) {
          const existingMark = await MarkEntryModel.findOne({
            projectId,
            userId,
            studentId: student._id,
            subjectId: subject._id
          });
          return {
            student: mapStudent(student),
            subject: mapSubject(subject),
            isAlreadyEntered: !!existingMark,
            existingMark: existingMark ? mapMarkEntry(existingMark) : undefined
          };
        }
      }
    }
    return null;
  }

  // --- MARK ENTRIES ---
  async getMarkEntries(projectId: string, userId: string): Promise<IMarkEntry[]> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) return [];
    const docs = await MarkEntryModel.find({ projectId, userId }).sort({ createdAt: -1 });
    return docs.map(mapMarkEntry);
  }

  async getMarkEntryById(id: string, userId: string): Promise<IMarkEntry | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const doc = await MarkEntryModel.findOne({ _id: id, userId });
    return doc ? mapMarkEntry(doc) : null;
  }

  async createMarkEntry(projectId: string, userId: string, kataCode: string, obtainedMarks: number): Promise<IMarkEntry> {
    if (!this.isValidId(projectId) || !this.isValidId(userId)) throw new Error('অবৈধ প্রজেক্ট আইডি।');
    const cleanCode = kataCode.trim();
    const ident = await this.identifyKataCode(projectId, userId, cleanCode);
    if (!ident) {
      throw new Error('এই কোডের কোনো শিক্ষার্থী বা বিষয় পাওয়া যায়নি।');
    }

    if (ident.isAlreadyEntered) {
      throw new Error('এই খাতার কোডের নম্বর ইতিমধ্যে এন্ট্রি করা হয়েছে।');
    }

    const marksNum = Number(obtainedMarks);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      throw new Error('প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।');
    }

    if (marksNum > ident.subject.totalMarks) {
      throw new Error(`প্রাপ্ত নম্বর বিষয়ের পূর্ণমান (${ident.subject.totalMarks})-এর বেশি হতে পারবে না।`);
    }

    try {
      const doc = await MarkEntryModel.create({
        userId,
        projectId,
        studentId: ident.student._id,
        subjectId: ident.subject._id,
        kataCode: cleanCode,
        obtainedMarks: marksNum
      });
      return mapMarkEntry(doc);
    } catch (err: any) {
      if (err?.code === 11000) {
        throw new Error('এই খাতার কোডের নম্বর ইতিমধ্যে এন্ট্রি করা হয়েছে।');
      }
      throw err;
    }
  }

  async updateMarkEntry(id: string, userId: string, obtainedMarks: number): Promise<IMarkEntry | null> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return null;
    const entry = await MarkEntryModel.findOne({ _id: id, userId });
    if (!entry) return null;

    const subject = await SubjectModel.findOne({ _id: entry.subjectId, userId });
    if (!subject) {
      throw new Error('সংশ্লিষ্ট বিষয় পাওয়া যায়নি।');
    }

    const marksNum = Number(obtainedMarks);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      throw new Error('প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।');
    }

    if (marksNum > subject.totalMarks) {
      throw new Error(`প্রাপ্ত নম্বর বিষয়ের পূর্ণমান (${subject.totalMarks})-এর বেশি হতে পারবে না।`);
    }

    entry.obtainedMarks = marksNum;
    await entry.save();
    return mapMarkEntry(entry);
  }

  async deleteMarkEntry(id: string, userId: string): Promise<boolean> {
    if (!this.isValidId(id) || !this.isValidId(userId)) return false;
    const deleted = await MarkEntryModel.findOneAndDelete({ _id: id, userId });
    return !!deleted;
  }

  async getProjectOverview(projectId: string, userId: string) {
    const project = await this.getProjectById(projectId, userId);
    if (!project) return null;

    const [totalSubjects, totalStudents, totalMarkEntries] = await Promise.all([
      SubjectModel.countDocuments({ projectId, userId }),
      StudentModel.countDocuments({ projectId, userId }),
      MarkEntryModel.countDocuments({ projectId, userId })
    ]);

    return {
      projectName: project.name,
      totalWorkingDays: project.totalWorkingDays,
      entryMode: (project.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code') as ProjectEntryMode,
      instituteName: project.instituteName || '',
      examName: project.examName || '',
      className: project.className || '',
      sectionName: project.sectionName || '',
      totalSubjects,
      totalStudents,
      totalMarkEntries
    };
  }
}

// ============================================================
// 2. Fallback Persistent Local JSON Database (when MongoDB daemon/URI unavailable)
// ============================================================
const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'database.json');

interface DatabaseData {
  users: IUser[];
  projects: IProject[];
  subjects: ISubject[];
  students: IStudent[];
  markEntries: IMarkEntry[];
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

class JsonDatabase implements IDatabaseAdapter {
  private data: DatabaseData = {
    users: [],
    projects: [],
    subjects: [],
    students: [],
    markEntries: []
  };

  constructor() {
    this.init();
  }

  private init() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = JSON.parse(raw);
        if (!this.data.users) this.data.users = [];
        if (!this.data.projects) this.data.projects = [];
        if (!this.data.subjects) this.data.subjects = [];
        if (!this.data.students) this.data.students = [];
        if (!this.data.markEntries) this.data.markEntries = [];
      } else {
        this.save();
      }
    } catch (err) {
      console.error('Error initializing database file:', err);
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error writing database file:', err);
    }
  }

  private normalizeJsonUser(user: IUser): IUser {
    return {
      ...user,
      role: user.role === 'admin' ? 'admin' : 'user',
      status: user.status === 'blocked' ? 'blocked' : 'active',
      tokenVersion: typeof user.tokenVersion === 'number' ? user.tokenVersion : 0
    };
  }

  // --- USERS ---
  async getUserById(id: string): Promise<IUser | null> {
    const user = this.data.users.find(u => u._id === id);
    return user ? this.normalizeJsonUser(user) : null;
  }

  async getUserByMobileNo(mobileNo: string): Promise<IUser | null> {
    const user = this.data.users.find(u => u.mobileNo === mobileNo);
    return user ? this.normalizeJsonUser(user) : null;
  }

  async createUser(name: string, mobileNo: string, passwordHash: string, role: UserRole = 'user'): Promise<IUser> {
    const cleanMobile = mobileNo.trim();
    const exists = this.data.users.some(u => u.mobileNo === cleanMobile);
    if (exists) {
      throw new Error('এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি একাউন্ট তৈরি করা আছে।');
    }

    const now = new Date().toISOString();
    const newUser: IUser = {
      _id: generateId(),
      name: name.trim(),
      mobileNo: cleanMobile,
      passwordHash,
      role: role === 'admin' ? 'admin' : 'user',
      status: 'active',
      tokenVersion: 0,
      createdAt: now,
      updatedAt: now
    };
    this.data.users.push(newUser);
    this.save();
    return { ...newUser };
  }

  async countAdmins(): Promise<number> {
    return this.data.users.filter(u => u.role === 'admin').length;
  }

  async updateUserStatus(id: string, status: UserStatus): Promise<IUser | null> {
    const index = this.data.users.findIndex(u => u._id === id);
    if (index === -1) return null;
    const nextStatus = status === 'blocked' ? 'blocked' : 'active';
    this.data.users[index].status = nextStatus;
    if (nextStatus === 'blocked') {
      this.data.users[index].tokenVersion = (this.data.users[index].tokenVersion ?? 0) + 1;
    }
    this.data.users[index].updatedAt = new Date().toISOString();
    this.save();
    return this.normalizeJsonUser(this.data.users[index]);
  }

  async updateUserRole(id: string, role: UserRole): Promise<IUser | null> {
    const index = this.data.users.findIndex(u => u._id === id);
    if (index === -1) return null;
    this.data.users[index].role = role === 'admin' ? 'admin' : 'user';
    this.data.users[index].tokenVersion = (this.data.users[index].tokenVersion ?? 0) + 1;
    this.data.users[index].updatedAt = new Date().toISOString();
    this.save();
    return this.normalizeJsonUser(this.data.users[index]);
  }

  async updateUserPasswordHash(id: string, passwordHash: string): Promise<boolean> {
    const index = this.data.users.findIndex(u => u._id === id);
    if (index === -1) return false;
    this.data.users[index].passwordHash = passwordHash;
    this.data.users[index].tokenVersion = (this.data.users[index].tokenVersion ?? 0) + 1;
    this.data.users[index].updatedAt = new Date().toISOString();
    this.save();
    return true;
  }

  async deleteUserAndData(id: string): Promise<boolean> {
    const initialLen = this.data.users.length;
    this.data.users = this.data.users.filter(u => u._id !== id);
    if (this.data.users.length === initialLen) return false;

    this.data.projects = this.data.projects.filter(p => p.userId !== id);
    this.data.subjects = this.data.subjects.filter(s => s.userId !== id);
    this.data.students = this.data.students.filter(s => s.userId !== id);
    this.data.markEntries = this.data.markEntries.filter(m => m.userId !== id);
    this.save();
    return true;
  }

  async getAdminOverview(): Promise<{ stats: AdminStats; users: AdminUserSummary[] }> {
    const mappedUsers: AdminUserSummary[] = [...this.data.users]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(raw => {
        const u = this.normalizeJsonUser(raw);
        return {
          _id: u._id,
          name: u.name,
          mobileNo: u.mobileNo,
          role: u.role,
          status: u.status,
          projectCount: this.data.projects.filter(p => p.userId === u._id).length,
          studentCount: this.data.students.filter(s => s.userId === u._id).length,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt
        };
      });

    const stats: AdminStats = {
      totalUsers: mappedUsers.length,
      activeUsers: mappedUsers.filter(u => u.status === 'active').length,
      blockedUsers: mappedUsers.filter(u => u.status === 'blocked').length,
      adminUsers: mappedUsers.filter(u => u.role === 'admin').length,
      totalProjects: this.data.projects.length,
      totalSubjects: this.data.subjects.length,
      totalStudents: this.data.students.length,
      totalMarkEntries: this.data.markEntries.length
    };

    return { stats, users: mappedUsers };
  }

  async getAdminUserProjects(userId: string): Promise<AdminUserProjectDetail[]> {
    return this.data.projects
      .filter(p => p.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(p => ({
        _id: p._id,
        name: p.name,
        totalWorkingDays: p.totalWorkingDays,
        instituteName: p.instituteName || '',
        examName: p.examName || '',
        className: p.className || '',
        sectionName: p.sectionName || '',
        subjectCount: this.data.subjects.filter(s => s.projectId === p._id && s.userId === userId).length,
        studentCount: this.data.students.filter(s => s.projectId === p._id && s.userId === userId).length,
        markEntryCount: this.data.markEntries.filter(m => m.projectId === p._id && m.userId === userId).length,
        createdAt: p.createdAt
      }));
  }

  // --- PROJECTS ---
  async getProjects(userId: string): Promise<IProject[]> {
    return this.data.projects
      .filter(p => p.userId === userId)
      .map(p => ({
        ...p,
        entryMode: (p.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code') as ProjectEntryMode,
        instituteName: p.instituteName || '',
        examName: p.examName || '',
        className: p.className || '',
        sectionName: p.sectionName || ''
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getProjectById(id: string, userId: string): Promise<IProject | null> {
    const project = this.data.projects.find(p => p._id === id && p.userId === userId);
    return project
      ? {
          ...project,
          entryMode: (project.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code') as ProjectEntryMode,
          instituteName: project.instituteName || '',
          examName: project.examName || '',
          className: project.className || '',
          sectionName: project.sectionName || ''
        }
      : null;
  }

  async createProject(userId: string, name: string, totalWorkingDays: number, meta?: ProjectMetaUpdate): Promise<IProject> {
    const workingDays = Number(totalWorkingDays);
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      throw new Error('মোট কার্যদিবস একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    const now = new Date().toISOString();
    const newProject: IProject = {
      _id: generateId(),
      userId,
      name: name.trim(),
      totalWorkingDays: workingDays,
      entryMode: meta?.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code',
      instituteName: (meta?.instituteName || '').trim(),
      examName: (meta?.examName || '').trim(),
      className: (meta?.className || '').trim(),
      sectionName: (meta?.sectionName || '').trim(),
      createdAt: now,
      updatedAt: now
    };
    this.data.projects.push(newProject);
    this.save();
    return newProject;
  }

  async updateProject(id: string, userId: string, name: string, totalWorkingDays: number, meta?: ProjectMetaUpdate): Promise<IProject | null> {
    const index = this.data.projects.findIndex(p => p._id === id && p.userId === userId);
    if (index === -1) return null;

    const workingDays = Number(totalWorkingDays);
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      throw new Error('মোট কার্যদিবস একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    const maxAttendance = this.data.students
      .filter(s => s.projectId === id && s.userId === userId)
      .reduce((max, s) => Math.max(max, Number(s.totalAttendance ?? 0)), 0);

    if (workingDays < maxAttendance) {
      throw new Error(`মোট কার্যদিবস বিদ্যমান শিক্ষার্থীর সর্বোচ্চ উপস্থিতি (${maxAttendance} দিন)-এর কম হতে পারবে না।`);
    }

    this.data.projects[index].name = name.trim();
    this.data.projects[index].totalWorkingDays = workingDays;
    if (meta) {
      if (meta.entryMode === 'kata-code' || meta.entryMode === 'direct-marks') {
        this.data.projects[index].entryMode = meta.entryMode;
      }
      if (meta.instituteName !== undefined) this.data.projects[index].instituteName = meta.instituteName.trim();
      if (meta.examName !== undefined) this.data.projects[index].examName = meta.examName.trim();
      if (meta.className !== undefined) this.data.projects[index].className = meta.className.trim();
      if (meta.sectionName !== undefined) this.data.projects[index].sectionName = meta.sectionName.trim();
    }
    this.data.projects[index].updatedAt = new Date().toISOString();
    this.save();
    return {
      ...this.data.projects[index],
      entryMode: this.data.projects[index].entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code',
      instituteName: this.data.projects[index].instituteName || '',
      examName: this.data.projects[index].examName || '',
      className: this.data.projects[index].className || '',
      sectionName: this.data.projects[index].sectionName || ''
    };
  }

  async updateProjectEntryMode(id: string, userId: string, entryMode: ProjectEntryMode): Promise<IProject | null> {
    const index = this.data.projects.findIndex(p => p._id === id && p.userId === userId);
    if (index === -1) return null;
    this.data.projects[index].entryMode = entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code';
    this.data.projects[index].updatedAt = new Date().toISOString();
    this.save();
    return {
      ...this.data.projects[index],
      entryMode: this.data.projects[index].entryMode,
      instituteName: this.data.projects[index].instituteName || '',
      examName: this.data.projects[index].examName || '',
      className: this.data.projects[index].className || '',
      sectionName: this.data.projects[index].sectionName || ''
    };
  }

  async deleteProject(id: string, userId: string): Promise<boolean> {
    const initialLen = this.data.projects.length;
    this.data.projects = this.data.projects.filter(p => !(p._id === id && p.userId === userId));
    if (this.data.projects.length === initialLen) return false;

    this.data.subjects = this.data.subjects.filter(s => !(s.projectId === id && s.userId === userId));
    this.data.students = this.data.students.filter(s => !(s.projectId === id && s.userId === userId));
    this.data.markEntries = this.data.markEntries.filter(m => !(m.projectId === id && m.userId === userId));
    this.save();
    return true;
  }

  // --- SUBJECTS ---
  async getSubjects(projectId: string, userId: string): Promise<ISubject[]> {
    return this.data.subjects
      .filter(s => s.projectId === projectId && s.userId === userId)
      .map(s => ({ ...s, isCompulsoryPass: s.isCompulsoryPass !== false }))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  async getSubjectById(id: string, userId: string): Promise<ISubject | null> {
    const sub = this.data.subjects.find(s => s._id === id && s.userId === userId);
    return sub ? { ...sub, isCompulsoryPass: sub.isCompulsoryPass !== false } : null;
  }

  async createSubject(
    projectId: string,
    userId: string,
    name: string,
    totalMarks: number,
    passMarks: number,
    isCompulsoryPass: boolean = true
  ): Promise<ISubject> {
    const project = this.data.projects.find(p => p._id === projectId && p.userId === userId);
    if (!project) {
      throw new Error('প্রজেক্ট পাওয়া যায়নি।');
    }

    const trimmedName = name.trim();
    const exists = this.data.subjects.some(
      s => s.projectId === projectId && s.userId === userId && s.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (exists) {
      throw new Error('এই প্রজেক্টে এই বিষয়ের নাম ইতিমধ্যে রয়েছে।');
    }

    const now = new Date().toISOString();
    const newSubject: ISubject = {
      _id: generateId(),
      userId,
      projectId,
      name: trimmedName,
      totalMarks: Number(totalMarks),
      passMarks: Number(passMarks),
      isCompulsoryPass: isCompulsoryPass !== false,
      createdAt: now,
      updatedAt: now
    };
    this.data.subjects.push(newSubject);
    this.save();
    return newSubject;
  }

  async updateSubject(
    id: string,
    userId: string,
    name: string,
    totalMarks: number,
    passMarks: number,
    isCompulsoryPass?: boolean
  ): Promise<ISubject | null> {
    const index = this.data.subjects.findIndex(s => s._id === id && s.userId === userId);
    if (index === -1) return null;

    const subject = this.data.subjects[index];
    const trimmedName = name.trim();

    const exists = this.data.subjects.some(
      s => s._id !== id && s.projectId === subject.projectId && s.userId === userId && s.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (exists) {
      throw new Error('এই প্রজেক্টে এই বিষয়ের নাম ইতিমধ্যে রয়েছে।');
    }

    const tMarks = Number(totalMarks);
    const existingMarks = this.data.markEntries.filter(m => m.subjectId === id && m.userId === userId);
    const maxObtained = existingMarks.reduce((max, m) => Math.max(max, Number(m.obtainedMarks ?? 0)), 0);
    if (existingMarks.length > 0 && tMarks < maxObtained) {
      throw new Error(`এই বিষয়ের পূর্ণমান বিদ্যমান সর্বোচ্চ প্রাপ্ত নম্বর (${maxObtained})-এর কম হতে পারবে না।`);
    }

    subject.name = trimmedName;
    subject.totalMarks = tMarks;
    subject.passMarks = Number(passMarks);
    if (isCompulsoryPass !== undefined) {
      subject.isCompulsoryPass = isCompulsoryPass !== false;
    } else if (subject.isCompulsoryPass === undefined) {
      subject.isCompulsoryPass = true;
    }
    subject.updatedAt = new Date().toISOString();
    this.save();
    return { ...subject, isCompulsoryPass: subject.isCompulsoryPass !== false };
  }

  async deleteSubject(id: string, userId: string): Promise<{ success: boolean; marksCount: number }> {
    const exists = this.data.subjects.some(s => s._id === id && s.userId === userId);
    if (!exists) {
      return { success: false, marksCount: 0 };
    }
    const marksCount = this.data.markEntries.filter(m => m.subjectId === id && m.userId === userId).length;
    this.data.markEntries = this.data.markEntries.filter(m => !(m.subjectId === id && m.userId === userId));
    this.data.students.forEach(student => {
      if (student.userId === userId) {
        student.subjectCodes = student.subjectCodes.filter(sc => sc.subjectId !== id);
      }
    });
    this.data.subjects = this.data.subjects.filter(s => !(s._id === id && s.userId === userId));
    this.save();
    return { success: true, marksCount };
  }

  // --- STUDENTS ---
  async getStudents(projectId: string, userId: string): Promise<IStudent[]> {
    return this.data.students
      .filter(s => s.projectId === projectId && s.userId === userId)
      .map(s => ({
        ...s,
        rollNo: s.rollNo || '',
        studentCode: s.studentCode || '',
        totalAttendance: Number(s.totalAttendance ?? 0)
      }))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  async getStudentById(id: string, userId: string): Promise<IStudent | null> {
    const student = this.data.students.find(s => s._id === id && s.userId === userId);
    return student
      ? {
          ...student,
          rollNo: student.rollNo || '',
          studentCode: student.studentCode || '',
          totalAttendance: Number(student.totalAttendance ?? 0)
        }
      : null;
  }

  async validateCodeUniqueness(
    projectId: string,
    userId: string,
    subjectCodes: { subjectId: string; code: string }[],
    excludeStudentId?: string
  ): Promise<{ isUnique: boolean; duplicateCode?: string }> {
    const normalizedCodes = new Set<string>();
    for (const sc of subjectCodes) {
      const codeUpper = sc.code.trim().toUpperCase();
      if (!codeUpper) continue;
      if (normalizedCodes.has(codeUpper)) {
        return { isUnique: false, duplicateCode: sc.code.trim() };
      }
      normalizedCodes.add(codeUpper);
    }

    const existingStudents = this.data.students.filter(
      s => s.projectId === projectId && s.userId === userId && s._id !== excludeStudentId
    );

    for (const student of existingStudents) {
      for (const sc of student.subjectCodes) {
        const existingCodeUpper = sc.code.trim().toUpperCase();
        if (normalizedCodes.has(existingCodeUpper)) {
          return { isUnique: false, duplicateCode: sc.code.trim() };
        }
      }
    }

    return { isUnique: true };
  }

  async createStudent(
    projectId: string,
    userId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance: number = 0,
    meta?: { rollNo?: string; studentCode?: string }
  ): Promise<IStudent> {
    const project = this.data.projects.find(p => p._id === projectId && p.userId === userId);
    if (!project) {
      throw new Error('প্রজেক্ট পাওয়া যায়নি।');
    }

    const attendanceNum = Number(totalAttendance ?? 0);
    if (!Number.isInteger(attendanceNum) || attendanceNum < 0) {
      throw new Error('মোট উপস্থিতি একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    if (attendanceNum > project.totalWorkingDays) {
      throw new Error(`শিক্ষার্থীর মোট উপস্থিতি প্রজেক্টের মোট কার্যদিবস (${project.totalWorkingDays} দিন)-এর বেশি হতে পারবে না।`);
    }

    const trimmedName = name.trim();
    const validSubjectIds = new Set(
      this.data.subjects.filter(s => s.projectId === projectId && s.userId === userId).map(s => s._id)
    );
    const seenSubjectIds = new Set<string>();
    const cleanCodes = subjectCodes.map(sc => {
      if (!validSubjectIds.has(sc.subjectId)) {
        throw new Error('অবৈধ বিষয় আইডি প্রদান করা হয়েছে।');
      }
      if (seenSubjectIds.has(sc.subjectId)) {
        throw new Error('একই বিষয়ের জন্য একাধিক কোড দেওয়া যাবে না।');
      }
      seenSubjectIds.add(sc.subjectId);
      return {
        subjectId: sc.subjectId,
        code: sc.code.trim()
      };
    });

    const check = await this.validateCodeUniqueness(projectId, userId, cleanCodes);
    if (!check.isUnique) {
      throw new Error(`কোড "${check.duplicateCode}" ইতিমধ্যে এই প্রজেক্টের অন্য কোনো শিক্ষার্থী বা বিষয়ে ব্যবহার করা হয়েছে।`);
    }

    const now = new Date().toISOString();
    const newStudent: IStudent = {
      _id: generateId(),
      userId,
      projectId,
      name: trimmedName,
      rollNo: (meta?.rollNo || '').trim(),
      studentCode: (meta?.studentCode || '').trim(),
      totalAttendance: attendanceNum,
      subjectCodes: cleanCodes,
      createdAt: now,
      updatedAt: now
    };

    this.data.students.push(newStudent);
    this.save();
    return newStudent;
  }

  async updateStudent(
    id: string,
    userId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance: number = 0,
    meta?: { rollNo?: string; studentCode?: string }
  ): Promise<IStudent | null> {
    const index = this.data.students.findIndex(s => s._id === id && s.userId === userId);
    if (index === -1) return null;

    const student = this.data.students[index];
    const project = this.data.projects.find(p => p._id === student.projectId && p.userId === userId);
    if (!project) {
      throw new Error('প্রজেক্ট পাওয়া যায়নি।');
    }

    const attendanceNum = Number(totalAttendance ?? 0);
    if (!Number.isInteger(attendanceNum) || attendanceNum < 0) {
      throw new Error('মোট উপস্থিতি একটি পূর্ণসংখ্যা (০ বা তার বেশি) হতে হবে।');
    }
    if (attendanceNum > project.totalWorkingDays) {
      throw new Error(`শিক্ষার্থীর মোট উপস্থিতি প্রজেক্টের মোট কার্যদিবস (${project.totalWorkingDays} দিন)-এর বেশি হতে পারবে না।`);
    }

    const validSubjectIds = new Set(
      this.data.subjects.filter(s => s.projectId === student.projectId && s.userId === userId).map(s => s._id)
    );
    const seenSubjectIds = new Set<string>();
    const cleanCodes = subjectCodes.map(sc => {
      if (!validSubjectIds.has(sc.subjectId)) {
        throw new Error('অবৈধ বিষয় আইডি প্রদান করা হয়েছে।');
      }
      if (seenSubjectIds.has(sc.subjectId)) {
        throw new Error('একই বিষয়ের জন্য একাধিক কোড দেওয়া যাবে না।');
      }
      seenSubjectIds.add(sc.subjectId);
      return {
        subjectId: sc.subjectId,
        code: sc.code.trim()
      };
    });

    const check = await this.validateCodeUniqueness(student.projectId, userId, cleanCodes, id);
    if (!check.isUnique) {
      throw new Error(`কোড "${check.duplicateCode}" ইতিমধ্যে এই প্রজেক্টের অন্য কোনো শিক্ষার্থী বা বিষয়ে ব্যবহার করা হয়েছে।`);
    }

    student.name = name.trim();
    if (meta?.rollNo !== undefined) student.rollNo = meta.rollNo.trim();
    if (meta?.studentCode !== undefined) student.studentCode = meta.studentCode.trim();
    student.totalAttendance = attendanceNum;
    for (const newSc of cleanCodes) {
      const oldSc = student.subjectCodes.find(o => o.subjectId === newSc.subjectId);
      if (oldSc && oldSc.code.trim() !== newSc.code.trim()) {
        const mark = this.data.markEntries.find(
          m => m.studentId === id && m.userId === userId && m.subjectId === newSc.subjectId
        );
        if (mark) {
          mark.kataCode = newSc.code.trim();
          mark.updatedAt = new Date().toISOString();
        }
      }
    }

    student.subjectCodes = cleanCodes;
    student.updatedAt = new Date().toISOString();
    this.save();
    return { ...student };
  }

  async deleteStudent(id: string, userId: string): Promise<boolean> {
    const initialLen = this.data.students.length;
    this.data.students = this.data.students.filter(s => !(s._id === id && s.userId === userId));
    if (this.data.students.length === initialLen) return false;
    this.data.markEntries = this.data.markEntries.filter(m => !(m.studentId === id && m.userId === userId));
    this.save();
    return true;
  }

  async syncStudentDirectMarks(
    projectId: string,
    userId: string,
    studentId: string,
    subjectMarks: { subjectId: string; obtainedMarks: number }[]
  ): Promise<void> {
    const student = this.data.students.find(s => s._id === studentId && s.projectId === projectId && s.userId === userId);
    if (!student) throw new Error('শিক্ষার্থী পাওয়া যায়নি।');

    const subjects = this.data.subjects.filter(s => s.projectId === projectId && s.userId === userId);
    const subjectMap = new Map(subjects.map(s => [s._id, s]));
    const incomingMap = new Map<string, number>();

    for (const item of subjectMarks) {
      if (!subjectMap.has(item.subjectId)) {
        throw new Error('অবৈধ বিষয় আইডি প্রদান করা হয়েছে।');
      }
      if (incomingMap.has(item.subjectId)) {
        throw new Error('একই বিষয়ের জন্য একাধিক নম্বর দেওয়া যাবে না।');
      }
      const sub = subjectMap.get(item.subjectId)!;
      const marksNum = Number(item.obtainedMarks);
      if (!Number.isFinite(marksNum) || marksNum < 0) {
        throw new Error(`"${sub.name}" বিষয়ের প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।`);
      }
      if (marksNum > sub.totalMarks) {
        throw new Error(`"${sub.name}" বিষয়ের প্রাপ্ত নম্বর পূর্ণমান (${sub.totalMarks})-এর বেশি হতে পারবে না।`);
      }
      incomingMap.set(item.subjectId, marksNum);
    }

    // Remove mark entries for subjects omitted from direct-marks list
    this.data.markEntries = this.data.markEntries.filter(
      m => !(m.projectId === projectId && m.userId === userId && m.studentId === studentId && !incomingMap.has(m.subjectId))
    );

    const now = new Date().toISOString();
    for (const [subId, marksNum] of incomingMap.entries()) {
      const existing = this.data.markEntries.find(
        m => m.projectId === projectId && m.userId === userId && m.studentId === studentId && m.subjectId === subId
      );
      if (existing) {
        existing.obtainedMarks = marksNum;
        existing.updatedAt = now;
      } else {
        const codeObj = student.subjectCodes.find(sc => sc.subjectId === subId);
        this.data.markEntries.push({
          _id: generateId(),
          userId,
          projectId,
          studentId,
          subjectId: subId,
          kataCode: codeObj?.code?.trim() || '',
          obtainedMarks: marksNum,
          createdAt: now,
          updatedAt: now
        });
      }
    }

    this.save();
  }

  // --- KATA CODE IDENTIFICATION ---
  async identifyKataCode(projectId: string, userId: string, code: string): Promise<{
    student: IStudent;
    subject: ISubject;
    isAlreadyEntered: boolean;
    existingMark?: IMarkEntry;
  } | null> {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return null;

    const students = this.data.students.filter(s => s.projectId === projectId && s.userId === userId);
    for (const student of students) {
      const match = student.subjectCodes.find(sc => sc.code.trim().toUpperCase() === cleanCode);
      if (match) {
        const subject = this.data.subjects.find(
          s => s._id === match.subjectId && s.projectId === projectId && s.userId === userId
        );
        if (subject) {
          const existingMark = this.data.markEntries.find(
            m =>
              m.projectId === projectId &&
              m.userId === userId &&
              m.studentId === student._id &&
              m.subjectId === subject._id
          );
          return {
            student: { ...student, totalAttendance: Number(student.totalAttendance ?? 0) },
            subject: { ...subject },
            isAlreadyEntered: !!existingMark,
            existingMark: existingMark ? { ...existingMark } : undefined
          };
        }
      }
    }
    return null;
  }

  // --- MARK ENTRIES ---
  async getMarkEntries(projectId: string, userId: string): Promise<IMarkEntry[]> {
    return this.data.markEntries
      .filter(m => m.projectId === projectId && m.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getMarkEntryById(id: string, userId: string): Promise<IMarkEntry | null> {
    const mark = this.data.markEntries.find(m => m._id === id && m.userId === userId);
    return mark ? { ...mark } : null;
  }

  async createMarkEntry(projectId: string, userId: string, kataCode: string, obtainedMarks: number): Promise<IMarkEntry> {
    const cleanCode = kataCode.trim();
    const ident = await this.identifyKataCode(projectId, userId, cleanCode);
    if (!ident) {
      throw new Error('এই কোডের কোনো শিক্ষার্থী বা বিষয় পাওয়া যায়নি।');
    }

    if (
      ident.isAlreadyEntered ||
      this.data.markEntries.some(
        m => m.projectId === projectId && m.userId === userId && m.studentId === ident.student._id && m.subjectId === ident.subject._id
      )
    ) {
      throw new Error('এই খাতার কোডের নম্বর ইতিমধ্যে এন্ট্রি করা হয়েছে।');
    }

    const marksNum = Number(obtainedMarks);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      throw new Error('প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।');
    }

    if (marksNum > ident.subject.totalMarks) {
      throw new Error(`প্রাপ্ত নম্বর বিষয়ের পূর্ণমান (${ident.subject.totalMarks})-এর বেশি হতে পারবে না।`);
    }

    const now = new Date().toISOString();
    const newEntry: IMarkEntry = {
      _id: generateId(),
      userId,
      projectId,
      studentId: ident.student._id,
      subjectId: ident.subject._id,
      kataCode: cleanCode,
      obtainedMarks: marksNum,
      createdAt: now,
      updatedAt: now
    };

    this.data.markEntries.push(newEntry);
    this.save();
    return newEntry;
  }

  async updateMarkEntry(id: string, userId: string, obtainedMarks: number): Promise<IMarkEntry | null> {
    const index = this.data.markEntries.findIndex(m => m._id === id && m.userId === userId);
    if (index === -1) return null;

    const entry = this.data.markEntries[index];
    const subject = this.data.subjects.find(s => s._id === entry.subjectId && s.userId === userId);
    if (!subject) {
      throw new Error('সংশ্লিষ্ট বিষয় পাওয়া যায়নি।');
    }

    const marksNum = Number(obtainedMarks);
    if (!Number.isFinite(marksNum) || marksNum < 0) {
      throw new Error('প্রাপ্ত নম্বর শূন্য বা তার বেশি হতে হবে।');
    }

    if (marksNum > subject.totalMarks) {
      throw new Error(`প্রাপ্ত নম্বর বিষয়ের পূর্ণমান (${subject.totalMarks})-এর বেশি হতে পারবে না।`);
    }

    entry.obtainedMarks = marksNum;
    entry.updatedAt = new Date().toISOString();
    this.save();
    return { ...entry };
  }

  async deleteMarkEntry(id: string, userId: string): Promise<boolean> {
    const initialLen = this.data.markEntries.length;
    this.data.markEntries = this.data.markEntries.filter(m => !(m._id === id && m.userId === userId));
    this.save();
    return this.data.markEntries.length < initialLen;
  }

  async getProjectOverview(projectId: string, userId: string) {
    const project = await this.getProjectById(projectId, userId);
    if (!project) return null;

    const totalSubjects = this.data.subjects.filter(s => s.projectId === projectId && s.userId === userId).length;
    const totalStudents = this.data.students.filter(s => s.projectId === projectId && s.userId === userId).length;
    const totalMarkEntries = this.data.markEntries.filter(m => m.projectId === projectId && m.userId === userId).length;

    return {
      projectName: project.name,
      totalWorkingDays: project.totalWorkingDays,
      entryMode: (project.entryMode === 'direct-marks' ? 'direct-marks' : 'kata-code') as ProjectEntryMode,
      instituteName: project.instituteName || '',
      examName: project.examName || '',
      className: project.className || '',
      sectionName: project.sectionName || '',
      totalSubjects,
      totalStudents,
      totalMarkEntries
    };
  }
}

// ============================================================
// Database Connection Manager (MongoDB via Mongoose + Fallback)
// ============================================================
let activeDatabase: IDatabaseAdapter = new JsonDatabase();
let activeDriver: 'mongodb' | 'json-fallback' = 'json-fallback';

function isLocalTcpReachable(host: string, port: number, timeoutMs = 250): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

export async function connectDatabase(): Promise<void> {
  const configuredUri = process.env.MONGODB_URI?.trim();
  const targetUri = configuredUri || 'mongodb://127.0.0.1:27017/exam_result_system';

  try {
    // Fast pre-check when URI points to a local MongoDB host so we don't trigger ECONNREFUSED errors
    const localMatch = targetUri.match(/^mongodb:\/\/(?:[^@]+@)?(127\.0\.0\.1|localhost)(?::(\d+))?/i);
    if (localMatch) {
      const host = localMatch[1];
      const port = localMatch[2] ? parseInt(localMatch[2], 10) : 27017;
      const reachable = await isLocalTcpReachable(host, port);
      if (!reachable) {
        activeDatabase = new JsonDatabase();
        activeDriver = 'json-fallback';
        console.log('Using local JSON persistence.');
        return;
      }
    } else if (!configuredUri) {
      activeDatabase = new JsonDatabase();
      activeDriver = 'json-fallback';
      console.log('Using local JSON persistence.');
      return;
    }

    mongoose.set('bufferCommands', false);
    await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: 3000
    });
    activeDatabase = new MongoDatabase();
    activeDriver = 'mongodb';
    console.log('Connected to MongoDB via Mongoose.');
  } catch {
    console.log('Using local JSON persistence.');
    activeDatabase = new JsonDatabase();
    activeDriver = 'json-fallback';
  }
}

export function getDatabaseStatus(): 'mongodb' | 'json-fallback' {
  return activeDriver;
}

export const db: IDatabaseAdapter = new Proxy({} as IDatabaseAdapter, {
  get(_target, prop: keyof IDatabaseAdapter) {
    const value = activeDatabase[prop];
    return typeof value === 'function' ? value.bind(activeDatabase) : value;
  }
});
