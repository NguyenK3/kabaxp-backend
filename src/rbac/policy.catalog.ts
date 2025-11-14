// src/rbac/policy.catalog.ts
export const AccessLevels = ['READ', 'WRITE', 'DELETE'] as const;
export type AccessLevel = (typeof AccessLevels)[number];
// (MỚI) Cho phép 'NONE' để khớp kết quả evaluate khi không có quyền
export type AccessLevelOrNone = AccessLevel | 'NONE' | null | undefined;

// Quyền theo domain ATS (code = unique slug trong bảng Permission)
export const PermissionCodes = [
  'jobs',
  'job_descriptions',
  'job_posts',
  'applications',
  'resumes',
  'assessments', // interview kits, test result
  'jd_reviews', // review/approve JD
  'approvals', // generic approval steps
  'background_checks',
  'offers',
  'referrals',
  'company_reviews',
  'reports',
  'settings',
] as const;
export type PermissionCode = (typeof PermissionCodes)[number];

// objectType chuẩn hoá theo domain
export const ObjectTypes = [
  'Job',
  'JobDescription',
  'JobPost',
  'JobApplication',
  'Resume',
  'AssessmentTest',
  'JDReview',
  'Approval',
  'BackgroundCheck',
  'JobOffer',
  'EmployeeReferral',
  'CompanyReview',
  'Report',
  'Setting',
] as const;
export type ObjectType = (typeof ObjectTypes)[number];

// KHÔNG còn 'NONE' ở đây; dùng null/undefined thay thế
export const levelRank = (lvl: AccessLevel | null | undefined) =>
  lvl === 'DELETE' ? 3 : lvl === 'WRITE' ? 2 : lvl === 'READ' ? 1 : 0;
