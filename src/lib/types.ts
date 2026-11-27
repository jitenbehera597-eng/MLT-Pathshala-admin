// Firestore data model — shared with the Android student app.
// Collection names and field names must stay in sync with the Android app
// and with firebase/firestore.rules.
export type Role = "student" | "admin";
export interface UserDoc {
  id: string; name: string; email: string; mobile?: string; photoUrl?: string;
  role: Role; isBlocked?: boolean; createdAt?: unknown; lastActiveAt?: unknown;
  enrolledCourseIds?: string[];
}
export interface Subject { id: string; name: string; code?: string; description?: string; order?: number; courseId?: string; createdAt?: unknown; }
export interface Chapter { id: string; subjectId: string; name: string; order?: number; description?: string; createdAt?: unknown; }
export interface Topic { id: string; chapterId: string; subjectId: string; name: string; order?: number; content?: string; createdAt?: unknown; }
export interface NoteDoc {
  id: string; title: string; subjectId: string; chapterId?: string; topicId?: string;
  kind: "note" | "book" | "paper"; isProtected: boolean; storagePath: string; fileUrl?: string;
  fileSize?: number; pageCount?: number; createdAt?: unknown; createdBy?: string;
}
export interface Question {
  id: string; question: string; optionA: string; optionB: string; optionC: string; optionD: string;
  correctOption: "A" | "B" | "C" | "D"; explanation?: string; subjectId: string; chapterId?: string;
  imageUrl?: string; marks?: number; negativeMarks?: number; isPreviousYear?: boolean; createdAt?: unknown;
}
export interface Quiz { id: string; title: string; subjectId?: string; durationMinutes: number; totalMarks: number; negativeMarking?: boolean; isDaily?: boolean; questionIds?: string[]; scheduledAt?: unknown; }
export interface Course {
  id: string; title: string; description?: string; category?: string; pricePaise: number;
  durationDays: number; isPublished: boolean; syllabus?: string[]; thumbnailUrl?: string;
  instructor?: string; createdAt?: unknown;
}
export interface Enrollment { id: string; userId: string; courseId: string; purchasedAt?: unknown; expiresAt?: unknown; status: "active" | "expired" | "revoked"; }
export interface Payment {
  id: string; userId: string; userName?: string; courseId: string; courseTitle?: string;
  amountPaise: number; currency: string; gateway?: string; gatewayOrderId?: string; gatewayPaymentId?: string;
  status: "verified" | "pending" | "failed" | "refunded"; createdAt?: unknown; verifiedAt?: unknown;
}
export interface Announcement { id: string; title: string; body: string; audience?: "all" | "course"; courseId?: string; createdAt?: unknown; createdBy?: string; }
export const COLLECTIONS = { users: "users", subjects: "subjects", chapters: "chapters", topics: "topics", notes: "notes", books: "books", questions: "questions", quizzes: "quizzes", courses: "courses", enrollments: "enrollments", payments: "payments", announcements: "announcements" } as const;
export function inr(paise: number): string { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }
export function formatDate(v: unknown): string {
  try { const d = (v as { toDate?: () => Date })?.toDate?.() ?? (v instanceof Date ? v : v ? new Date(v as string) : null); return d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"; } catch { return "—"; }
}
