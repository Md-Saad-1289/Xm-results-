import {
  AuthResponse,
  AuthUser,
  ImpersonationAdmin,
  AdminStats,
  AdminUserSummary,
  AdminUserProjectDetail,
  UserRole,
  UserStatus,
  ProjectEntryMode,
  Project,
  Subject,
  Student,
  MarkEntry,
  ProjectOverview,
  StudentResult,
  MarksheetData,
  KataIdentification
} from '../types';

// Keep auth token strictly in memory (never in localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function request<T>(url: string, options?: RequestInit, suppressUnauthorized = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options?.headers as Record<string, string> | undefined)
  };

  if (inMemoryAuthToken) {
    headers['Authorization'] = `Bearer ${inMemoryAuthToken}`;
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers
  });

  let data: any = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const isAuthAttempt =
      url.startsWith('/api/auth/login') ||
      url.startsWith('/api/auth/register') ||
      url.startsWith('/api/auth/admin-setup');
    const isBlockedSession = res.status === 403 && typeof data?.error === 'string' && data.error.includes('Blocked');
    if (!suppressUnauthorized && (res.status === 401 || isBlockedSession) && !isAuthAttempt && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new Error(data.error || 'একটি ত্রুটি ঘটেছে। পুনরায় চেষ্টা করুন।');
  }
  return data;
}

export const api = {
  // Authentication & Admin Setup
  async register(name: string, mobileNo: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, mobileNo, password })
    });
  },
  async login(mobileNo: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobileNo, password })
    });
  },
  async getAdminSetupStatus(): Promise<{ needsSetup: boolean; envConfigured: boolean }> {
    return request<{ needsSetup: boolean; envConfigured: boolean }>('/api/auth/admin-setup-status');
  },
  async setupAdmin(name: string, mobileNo: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify({ name, mobileNo, password })
    });
  },
  async getMe(suppressUnauthorized = false): Promise<{ user: AuthUser; impersonatedBy?: ImpersonationAdmin | null }> {
    return request<{ user: AuthUser; impersonatedBy?: ImpersonationAdmin | null }>('/api/auth/me', undefined, suppressUnauthorized);
  },
  async stopImpersonation(): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/stop-impersonation', {
      method: 'POST'
    });
  },
  async logout(): Promise<{ message: string }> {
    return request<{ message: string }>('/api/auth/logout', {
      method: 'POST'
    });
  },

  // Admin Management
  async getAdminOverview(
    search?: string,
    filter?: string,
    signal?: AbortSignal
  ): Promise<{ stats: AdminStats; users: AdminUserSummary[] }> {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (filter && filter !== 'all') params.set('filter', filter);
    const qs = params.toString();
    return request<{ stats: AdminStats; users: AdminUserSummary[] }>(`/api/admin/overview${qs ? `?${qs}` : ''}`, {
      signal
    });
  },
  async getAdminUserProjects(userId: string): Promise<{
    user: { _id: string; name: string; mobileNo: string; role: UserRole; status: UserStatus; createdAt: string };
    projects: AdminUserProjectDetail[];
  }> {
    return request(`/api/admin/users/${userId}/projects`);
  },
  async updateAdminUserStatus(userId: string, status: UserStatus): Promise<{ message: string; user: AuthUser }> {
    return request(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },
  async updateAdminUserRole(userId: string, role: UserRole): Promise<{ message: string; user: AuthUser }> {
    return request(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role })
    });
  },
  async resetAdminUserPassword(userId: string, newPassword: string): Promise<{ message: string }> {
    return request(`/api/admin/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    });
  },
  async impersonateAdminUser(userId: string): Promise<AuthResponse> {
    return request<AuthResponse>(`/api/admin/users/${userId}/impersonate`, {
      method: 'POST'
    });
  },
  async deleteAdminUser(userId: string): Promise<{ message: string }> {
    return request(`/api/admin/users/${userId}`, {
      method: 'DELETE'
    });
  },

  // Projects
  async getProjects(): Promise<Project[]> {
    return request<Project[]>('/api/projects');
  },
  async getProject(id: string): Promise<Project> {
    return request<Project>(`/api/projects/${id}`);
  },
  async getProjectOverview(id: string): Promise<ProjectOverview> {
    return request<ProjectOverview>(`/api/projects/${id}/overview`);
  },
  async createProject(name: string, totalWorkingDays: number): Promise<Project> {
    return request<Project>('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name, totalWorkingDays })
    });
  },
  async updateProject(
    id: string,
    name: string,
    totalWorkingDays: number,
    meta?: { entryMode?: ProjectEntryMode; instituteName?: string; examName?: string; className?: string; sectionName?: string }
  ): Promise<Project> {
    return request<Project>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, totalWorkingDays, ...meta })
    });
  },
  async updateProjectEntryMode(id: string, entryMode: ProjectEntryMode): Promise<Project> {
    return request<Project>(`/api/projects/${id}/entry-mode`, {
      method: 'PATCH',
      body: JSON.stringify({ entryMode })
    });
  },
  async deleteProject(id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/projects/${id}`, {
      method: 'DELETE'
    });
  },

  // Subjects
  async getSubjects(projectId: string): Promise<Subject[]> {
    return request<Subject[]>(`/api/projects/${projectId}/subjects`);
  },
  async createSubject(
    projectId: string,
    name: string,
    totalMarks: number,
    passMarks: number,
    isCompulsoryPass: boolean = true
  ): Promise<Subject> {
    return request<Subject>(`/api/projects/${projectId}/subjects`, {
      method: 'POST',
      body: JSON.stringify({ name, totalMarks, passMarks, isCompulsoryPass })
    });
  },
  async updateSubject(
    projectId: string,
    id: string,
    name: string,
    totalMarks: number,
    passMarks: number,
    isCompulsoryPass: boolean = true
  ): Promise<Subject> {
    return request<Subject>(`/api/projects/${projectId}/subjects/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, totalMarks, passMarks, isCompulsoryPass })
    });
  },
  async deleteSubject(projectId: string, id: string): Promise<{ message: string; marksRemoved: number }> {
    return request<{ message: string; marksRemoved: number }>(`/api/projects/${projectId}/subjects/${id}`, {
      method: 'DELETE'
    });
  },

  // Students
  async getStudents(projectId: string, search?: string): Promise<Student[]> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<Student[]>(`/api/projects/${projectId}/students${query}`);
  },
  async createStudent(
    projectId: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance: number,
    meta?: { rollNo?: string; studentCode?: string },
    subjectMarks?: { subjectId: string; obtainedMarks: number }[]
  ): Promise<Student> {
    return request<Student>(`/api/projects/${projectId}/students`, {
      method: 'POST',
      body: JSON.stringify({ name, subjectCodes, subjectMarks, totalAttendance, ...meta })
    });
  },
  async updateStudent(
    projectId: string,
    id: string,
    name: string,
    subjectCodes: { subjectId: string; code: string }[],
    totalAttendance: number,
    meta?: { rollNo?: string; studentCode?: string },
    subjectMarks?: { subjectId: string; obtainedMarks: number }[]
  ): Promise<Student> {
    return request<Student>(`/api/projects/${projectId}/students/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, subjectCodes, subjectMarks, totalAttendance, ...meta })
    });
  },
  async deleteStudent(projectId: string, id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/projects/${projectId}/students/${id}`, {
      method: 'DELETE'
    });
  },

  // Mark Entries
  async getMarkEntries(projectId: string): Promise<MarkEntry[]> {
    return request<MarkEntry[]>(`/api/projects/${projectId}/mark-entries`);
  },
  async identifyKataCode(projectId: string, code: string, signal?: AbortSignal): Promise<KataIdentification> {
    return request<KataIdentification>(
      `/api/projects/${projectId}/mark-entries/identify?code=${encodeURIComponent(code)}`,
      { signal }
    );
  },
  async createMarkEntry(projectId: string, kataCode: string, obtainedMarks: number): Promise<MarkEntry> {
    return request<MarkEntry>(`/api/projects/${projectId}/mark-entries`, {
      method: 'POST',
      body: JSON.stringify({ kataCode, obtainedMarks })
    });
  },
  async updateMarkEntry(projectId: string, id: string, obtainedMarks: number): Promise<MarkEntry> {
    return request<MarkEntry>(`/api/projects/${projectId}/mark-entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ obtainedMarks })
    });
  },
  async deleteMarkEntry(projectId: string, id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/projects/${projectId}/mark-entries/${id}`, {
      method: 'DELETE'
    });
  },

  // Results & Marksheet
  async getResults(projectId: string, search?: string): Promise<{
    project: {
      _id: string;
      name: string;
      totalWorkingDays: number;
      instituteName?: string;
      examName?: string;
      className?: string;
      sectionName?: string;
    };
    results: StudentResult[];
  }> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return request(`/api/projects/${projectId}/results${query}`);
  },
  async getMarksheet(projectId: string, studentId: string): Promise<MarksheetData> {
    return request<MarksheetData>(`/api/projects/${projectId}/results/${studentId}/marksheet`);
  }
};
