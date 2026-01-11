-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PartnershipType" AS ENUM ('STRATEGIC', 'TECHNOLOGY', 'CHANNEL', 'SUPPLIER', 'CUSTOMER', 'OTHER');

-- CreateEnum
CREATE TYPE "JDReviewType" AS ENUM ('DIVERSITY', 'LEGAL', 'BRANDING');

-- CreateEnum
CREATE TYPE "JDReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AccessLevel" AS ENUM ('READ', 'WRITE', 'DELETE');

-- CreateEnum
CREATE TYPE "InterviewStageType" AS ENUM ('SCREENING', 'TECH', 'HR', 'MANAGER', 'LOOP', 'BAR_RAISING');

-- CreateEnum
CREATE TYPE "InterviewStatus" AS ENUM ('PLANNING', 'SCHEDULED', 'COMPLETED', 'NO_SHOW', 'CANCELLED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "InterviewLocationType" AS ENUM ('ONSITE', 'REMOTE');

-- CreateEnum
CREATE TYPE "MeetingProvider" AS ENUM ('GOOGLE_MEET', 'TEAMS', 'ZOOM', 'OTHER');

-- CreateEnum
CREATE TYPE "PanelRole" AS ENUM ('LEAD', 'SCRIBE', 'OBSERVER');

-- CreateEnum
CREATE TYPE "FeedbackDecision" AS ENUM ('STRONG_YES', 'YES', 'LEANING_NO', 'NO', 'STRONG_NO');

-- CreateEnum
CREATE TYPE "NoteVisibility" AS ENUM ('INTERNAL', 'TEAM');

-- CreateEnum
CREATE TYPE "ReminderType" AS ENUM ('BEFORE_START', 'FEEDBACK_DUE');

-- CreateEnum
CREATE TYPE "UserRecommendationFeedback" AS ENUM ('LIKE', 'DISLIKE', 'IGNORED', 'APPLIED');

-- CreateEnum
CREATE TYPE "ApprovalType" AS ENUM ('OFFER', 'SALARY', 'BACKGROUND_CHECK');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BackgroundCheckStatus" AS ENUM ('PENDING', 'CLEAR', 'FLAGGED');

-- CreateEnum
CREATE TYPE "JobOfferStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('PENDING', 'HIRED', 'REJECTED');

-- CreateTable
CREATE TABLE "Users" (
    "id" SERIAL NOT NULL,
    "lastLoginAt" TIMESTAMP(3),
    "emailVerifiedAt" TIMESTAMP(3),
    "firstName" TEXT,
    "lastName" TEXT,
    "displayName" TEXT,
    "email" TEXT NOT NULL,
    "phoneNumber" TEXT,
    "imagePersonal" JSONB,
    "descriptionPersonal" TEXT,
    "summaryPersonal" TEXT,
    "jobAlertsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "addedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedDate" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),
    "userCredentialId" INTEGER,

    CONSTRAINT "Users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserCredentials" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "passwordHash" TEXT,
    "passwordUpdated" TIMESTAMP(3),
    "twoFAEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFASecret" TEXT,

    CONSTRAINT "UserCredentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OAuthAccounts" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "expiresAt" TIMESTAMP(3),
    "profile" JSONB,

    CONSTRAINT "OAuthAccounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshTokens" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "userAgent" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefreshTokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailVerificationTokens" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailVerificationTokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetTokens" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordResetTokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempts" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "email" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,

    CONSTRAINT "LoginAttempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "planType" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "durationDays" INTEGER NOT NULL,
    "jobPostQuota" INTEGER NOT NULL,
    "stripePriceId" TEXT,
    "features" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanySubscription" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "companyId" INTEGER NOT NULL,
    "planId" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "jobPostsRemaining" INTEGER NOT NULL,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" SERIAL NOT NULL,
    "companySubscriptionId" INTEGER,
    "provider" TEXT NOT NULL,
    "providerPaymentId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL,
    "paidAt" TIMESTAMP(3),
    "raw" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Companies" (
    "id" SERIAL NOT NULL,
    "name" TEXT,
    "logoCompany" JSONB,
    "bannerCompany" JSONB,
    "emailCompany" TEXT,
    "typeCompany" TEXT,
    "industryCompany" TEXT,
    "sizeCompany" INTEGER,
    "location" JSONB,
    "foundedYear" INTEGER,
    "overviewCompany" TEXT,
    "imageCompany" JSONB,
    "descriptionCompany" TEXT,
    "summaryCompany" TEXT,
    "link" VARCHAR(200),
    "addedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedDate" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),

    CONSTRAINT "Companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyReviews" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "reviewerId" INTEGER NOT NULL,
    "rating" SMALLINT,
    "title" TEXT,
    "content" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),
    "status" "ReviewStatus",

    CONSTRAINT "CompanyReviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeCompany" (
    "userId" INTEGER NOT NULL,
    "companyId" INTEGER NOT NULL,
    "roleInCompany" TEXT,

    CONSTRAINT "EmployeeCompany_pkey" PRIMARY KEY ("userId","companyId")
);

-- CreateTable
CREATE TABLE "Partners" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "logoUrl" VARCHAR(500),
    "website" VARCHAR(500),
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),

    CONSTRAINT "Partners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyPartners" (
    "companyId" INTEGER NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "partnership" "PartnershipType",
    "startedOn" TIMESTAMP(3),
    "endedOn" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyPartners_pkey" PRIMARY KEY ("companyId","partnerId")
);

-- CreateTable
CREATE TABLE "Jobs" (
    "id" SERIAL NOT NULL,
    "nameJob" TEXT,
    "typeJob" TEXT,
    "schedule" JSONB,
    "skills" JSONB,
    "domain" TEXT,
    "major" TEXT,
    "experienceYearsMin" INTEGER,
    "experienceYearsMax" INTEGER,
    "salaryFrom" INTEGER,
    "salaryTo" INTEGER,
    "currency" TEXT,
    "summaryJob" TEXT,
    "shiftHours" TEXT,
    "shiftDates" JSONB,
    "numberOfHires" INTEGER,
    "startedDate" TIMESTAMP(3),
    "expiredDate" TIMESTAMP(3),
    "addedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedDate" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),

    CONSTRAINT "Jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BenefitGroup" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "titleBenefits" TEXT NOT NULL,
    "icon" TEXT,
    "subtitleBenefit" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BenefitGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Benefit" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Benefit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobBenefit" (
    "jobId" INTEGER NOT NULL,
    "benefitId" INTEGER NOT NULL,
    "jobDescriptionId" INTEGER,

    CONSTRAINT "JobBenefit_pkey" PRIMARY KEY ("jobId","benefitId")
);

-- CreateTable
CREATE TABLE "JobDescriptions" (
    "id" SERIAL NOT NULL,
    "jobsId" INTEGER NOT NULL,
    "createdBy" INTEGER NOT NULL,
    "describeJob" TEXT,
    "requirementMandatory" TEXT,
    "primitiveSkills" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobDescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobPosts" (
    "id" SERIAL NOT NULL,
    "jobDescriptionId" INTEGER NOT NULL,
    "companyId" INTEGER NOT NULL,
    "recruiterId" INTEGER NOT NULL,
    "hiringManagerId" INTEGER NOT NULL,
    "postedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3),
    "status" TEXT,
    "userId" INTEGER,

    CONSTRAINT "JobPosts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobPostView" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "userId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobPostView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobPostSave" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobPostSave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyRatingAgg" (
    "companyId" INTEGER NOT NULL,
    "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyRatingAgg_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "JDReviews" (
    "jobDescriptionId" INTEGER NOT NULL,
    "reviewerId" INTEGER NOT NULL,
    "reviewType" "JDReviewType",
    "status" "JDReviewStatus",
    "comments" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "JDReviews_pkey" PRIMARY KEY ("jobDescriptionId","reviewerId")
);

-- CreateTable
CREATE TABLE "ResumePersonal" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "linkCV" TEXT,
    "note" TEXT,
    "addedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedDate" TIMESTAMP(3),

    CONSTRAINT "ResumePersonal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResumeUpload" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "downloadUrl" TEXT,
    "pathname" TEXT,
    "filename" TEXT,
    "contentType" TEXT,
    "size" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ResumeUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Roles" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(50),

    CONSTRAINT "Roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleHierarchy" (
    "parentRoleId" INTEGER NOT NULL,
    "childRoleId" INTEGER NOT NULL,

    CONSTRAINT "RoleHierarchy_pkey" PRIMARY KEY ("parentRoleId","childRoleId")
);

-- CreateTable
CREATE TABLE "UserRoles" (
    "userId" INTEGER NOT NULL,
    "roleId" INTEGER NOT NULL,
    "context" JSONB,

    CONSTRAINT "UserRoles_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "Permissions" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100),
    "description" TEXT,

    CONSTRAINT "Permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermissions" (
    "roleId" INTEGER NOT NULL,
    "permissionId" INTEGER NOT NULL,
    "objectType" TEXT NOT NULL,
    "objectId" INTEGER NOT NULL,
    "accessLevel" "AccessLevel",

    CONSTRAINT "RolePermissions_pkey" PRIMARY KEY ("roleId","permissionId","objectType","objectId")
);

-- CreateTable
CREATE TABLE "AccessPolicies" (
    "id" SERIAL NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" INTEGER NOT NULL,
    "objectType" TEXT NOT NULL,
    "objectId" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "condition" JSONB,

    CONSTRAINT "AccessPolicies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "entity" TEXT,
    "entityId" INTEGER,
    "userId" INTEGER NOT NULL,
    "action" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" JSONB,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Interview" (
    "id" SERIAL NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "jobPostId" INTEGER,
    "stageType" "InterviewStageType" NOT NULL,
    "roundIndex" INTEGER NOT NULL DEFAULT 1,
    "status" "InterviewStatus" NOT NULL,
    "scheduledStart" TIMESTAMP(3),
    "scheduledEnd" TIMESTAMP(3),
    "timezone" TEXT,
    "locationType" "InterviewLocationType" NOT NULL,
    "locationAddress" TEXT,
    "meetingProvider" "MeetingProvider",
    "meetingLink" VARCHAR(2048),
    "calendarEventId" VARCHAR(512),
    "kitSnapshotJson" JSONB,
    "consentRecording" BOOLEAN NOT NULL DEFAULT false,
    "createdById" INTEGER NOT NULL,
    "updatedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" INTEGER,

    CONSTRAINT "Interview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewerAssignment" (
    "interviewId" INTEGER NOT NULL,
    "interviewerId" INTEGER NOT NULL,
    "role" "PanelRole" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "InterviewerAssignment_pkey" PRIMARY KEY ("interviewId","interviewerId")
);

-- CreateTable
CREATE TABLE "InterviewFeedback" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "interviewerId" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "lockVisible" BOOLEAN NOT NULL DEFAULT false,
    "overall" INTEGER,
    "ratingsJson" JSONB,
    "reasons" TEXT,
    "recommendation" "FeedbackDecision",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" INTEGER,

    CONSTRAINT "InterviewFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewNote" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "atSecond" INTEGER,
    "visibility" "NoteVisibility" NOT NULL DEFAULT 'INTERNAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionBank" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "roleTag" TEXT,
    "language" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionBank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" SERIAL NOT NULL,
    "bankId" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "competencyKey" TEXT,
    "difficulty" INTEGER,
    "sampleAnswer" TEXT,
    "tags" TEXT[],
    "language" TEXT,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RubricTemplate" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "scaleMax" INTEGER NOT NULL DEFAULT 4,
    "language" TEXT,

    CONSTRAINT "RubricTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RubricCriterionTemplate" (
    "id" SERIAL NOT NULL,
    "rubricId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "examples" TEXT,

    CONSTRAINT "RubricCriterionTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationTest" (
    "id" SERIAL NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "questionBankId" INTEGER NOT NULL,
    "rubricTemplateId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewTemplate" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "jobPostId" INTEGER,
    "roleTag" TEXT,
    "timeSLAHours" INTEGER,

    CONSTRAINT "InterviewTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageTemplate" (
    "id" SERIAL NOT NULL,
    "interviewTemplateId" INTEGER NOT NULL,
    "stageType" "InterviewStageType" NOT NULL,
    "name" TEXT NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "rubricId" INTEGER,
    "questionBankId" INTEGER,
    "interviewerCount" INTEGER,
    "anonymize" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewQuestionUsage" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "questionId" INTEGER NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "InterviewQuestionUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidatePortalToken" (
    "token" TEXT NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidatePortalToken_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "InterviewRecording" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "provider" "MeetingProvider" NOT NULL,
    "fileUrl" VARCHAR(2048) NOT NULL,
    "transcriptUrl" VARCHAR(2048),
    "speakerDiarization" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewRecording_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InterviewReminder" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "type" "ReminderType" NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "InterviewReminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AICounts" (
    "userId" INTEGER NOT NULL,
    "usageType" TEXT NOT NULL,
    "usageDate" TIMESTAMP(3) NOT NULL,
    "details" JSONB,

    CONSTRAINT "AICounts_pkey" PRIMARY KEY ("userId","usageType","usageDate")
);

-- CreateTable
CREATE TABLE "CVTemplates" (
    "id" SERIAL NOT NULL,
    "name" TEXT,
    "templateFile" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CVTemplates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneratedCVs" (
    "id" SERIAL NOT NULL,
    "templateId" INTEGER NOT NULL,
    "generatedBy" INTEGER NOT NULL,
    "jobDescriptionId" INTEGER NOT NULL,
    "content" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedCVs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResumeParsing" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "parsedData" JSONB,
    "parsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResumeParsing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobRecommendations" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER,
    "score" DECIMAL(10,4),
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobRecommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeneratedRecommendations" (
    "id" SERIAL NOT NULL,
    "recommendationId" INTEGER NOT NULL,
    "content" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedRecommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecommendationFeedback" (
    "recommendationId" INTEGER NOT NULL,
    "userFeedback" "UserRecommendationFeedback" NOT NULL,
    "feedbackAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationFeedback_pkey" PRIMARY KEY ("recommendationId","userFeedback","feedbackAt")
);

-- CreateTable
CREATE TABLE "CandidateStage" (
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "stage" TEXT NOT NULL,
    "enteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "exitedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "sequence" INTEGER NOT NULL,

    CONSTRAINT "CandidateStage_pkey" PRIMARY KEY ("userId","jobPostId","stage","sequence")
);

-- CreateTable
CREATE TABLE "CandidateSources" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "sourceType" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateSources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalStages" (
    "id" SERIAL NOT NULL,
    "candidateId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "approvalType" "ApprovalType",
    "approvedBy" INTEGER NOT NULL,
    "status" "ApprovalStatus",
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "ApprovalStages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EEOData" (
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "gender" TEXT,
    "raceEthnicity" TEXT,
    "veteranStatus" TEXT,
    "disabilityStatus" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EEOData_pkey" PRIMARY KEY ("userId","jobPostId","collectedAt")
);

-- CreateTable
CREATE TABLE "BackgroundChecks" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "status" "BackgroundCheckStatus",
    "reportLink" TEXT,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "BackgroundChecks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobOffers" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "JobOfferStatus",
    "acceptedAt" TIMESTAMP(3),

    CONSTRAINT "JobOffers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentTests" (
    "id" SERIAL NOT NULL,
    "name" TEXT,
    "description" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentTests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateTestResults" (
    "testId" INTEGER NOT NULL,
    "candidateId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "score" DECIMAL(10,2),
    "resultData" JSONB,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CandidateTestResults_pkey" PRIMARY KEY ("testId","candidateId","jobPostId")
);

-- CreateTable
CREATE TABLE "ProctorLogs" (
    "scheduleId" INTEGER NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" JSONB,

    CONSTRAINT "ProctorLogs_pkey" PRIMARY KEY ("scheduleId","eventTime","eventType")
);

-- CreateTable
CREATE TABLE "SchedulerNotifications" (
    "scheduleId" INTEGER NOT NULL,
    "sendAt" TIMESTAMP(3) NOT NULL,
    "channel" TEXT,
    "status" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchedulerNotifications_pkey" PRIMARY KEY ("scheduleId","sendAt")
);

-- CreateTable
CREATE TABLE "EmployeeReferrals" (
    "id" SERIAL NOT NULL,
    "referrerId" INTEGER NOT NULL,
    "candidateId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "referralLink" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ReferralStatus",
    "rewardPaid" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EmployeeReferrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningResources" (
    "id" SERIAL NOT NULL,
    "title" TEXT,
    "url" TEXT,
    "type" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningResources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecommendationLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "embeddingScore" DOUBLE PRECISION,
    "finalScore" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobPostEmbeddings" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "embedding" vector(1024) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobPostEmbeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailNotificationLogs" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "queryHash" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "meta" JSONB,

    CONSTRAINT "EmailNotificationLogs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSearchEvents" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "queryText" TEXT NOT NULL,
    "queryHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserSearchEvents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Users_email_key" ON "Users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserCredentials_userId_key" ON "UserCredentials"("userId");

-- CreateIndex
CREATE INDEX "OAuthAccounts_userId_idx" ON "OAuthAccounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "uq_oauth_provider_providerAccountId" ON "OAuthAccounts"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshTokens_token_key" ON "RefreshTokens"("token");

-- CreateIndex
CREATE INDEX "idx_refresh_userid" ON "RefreshTokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationTokens_token_key" ON "EmailVerificationTokens"("token");

-- CreateIndex
CREATE INDEX "idx_emailverify_userid" ON "EmailVerificationTokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetTokens_token_key" ON "PasswordResetTokens"("token");

-- CreateIndex
CREATE INDEX "idx_pwdreset_userid" ON "PasswordResetTokens"("userId");

-- CreateIndex
CREATE INDEX "LoginAttempts_email_idx" ON "LoginAttempts"("email");

-- CreateIndex
CREATE INDEX "LoginAttempts_userId_idx" ON "LoginAttempts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_code_key" ON "Plan"("code");

-- CreateIndex
CREATE INDEX "CompanySubscription_companyId_status_endsAt_idx" ON "CompanySubscription"("companyId", "status", "endsAt");

-- CreateIndex
CREATE INDEX "payment_provider_lookup" ON "Payment"("provider", "providerPaymentId");

-- CreateIndex
CREATE INDEX "CompanyReviews_companyId_idx" ON "CompanyReviews"("companyId");

-- CreateIndex
CREATE INDEX "CompanyReviews_reviewerId_idx" ON "CompanyReviews"("reviewerId");

-- CreateIndex
CREATE INDEX "idx_partners_name" ON "Partners"("name");

-- CreateIndex
CREATE INDEX "idx_cop_partnerid" ON "CompanyPartners"("partnerId");

-- CreateIndex
CREATE INDEX "idx_cop_companyid" ON "CompanyPartners"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "BenefitGroup_code_key" ON "BenefitGroup"("code");

-- CreateIndex
CREATE INDEX "JobDescriptions_jobsId_idx" ON "JobDescriptions"("jobsId");

-- CreateIndex
CREATE INDEX "JobDescriptions_createdBy_idx" ON "JobDescriptions"("createdBy");

-- CreateIndex
CREATE INDEX "JobPosts_companyId_idx" ON "JobPosts"("companyId");

-- CreateIndex
CREATE INDEX "JobPosts_recruiterId_idx" ON "JobPosts"("recruiterId");

-- CreateIndex
CREATE INDEX "JobPosts_hiringManagerId_idx" ON "JobPosts"("hiringManagerId");

-- CreateIndex
CREATE INDEX "JobPosts_status_idx" ON "JobPosts"("status");

-- CreateIndex
CREATE INDEX "JobPostView_jobPostId_idx" ON "JobPostView"("jobPostId");

-- CreateIndex
CREATE INDEX "JobPostView_userId_idx" ON "JobPostView"("userId");

-- CreateIndex
CREATE INDEX "JobPostView_createdAt_idx" ON "JobPostView"("createdAt");

-- CreateIndex
CREATE INDEX "JobPostSave_jobPostId_idx" ON "JobPostSave"("jobPostId");

-- CreateIndex
CREATE INDEX "JobPostSave_userId_idx" ON "JobPostSave"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "JobPostSave_jobPostId_userId_key" ON "JobPostSave"("jobPostId", "userId");

-- CreateIndex
CREATE INDEX "JDReviews_status_idx" ON "JDReviews"("status");

-- CreateIndex
CREATE INDEX "ResumePersonal_jobPostId_idx" ON "ResumePersonal"("jobPostId");

-- CreateIndex
CREATE INDEX "ResumePersonal_userId_idx" ON "ResumePersonal"("userId");

-- CreateIndex
CREATE INDEX "ResumeUpload_jobPostId_idx" ON "ResumeUpload"("jobPostId");

-- CreateIndex
CREATE INDEX "ResumeUpload_userId_idx" ON "ResumeUpload"("userId");

-- CreateIndex
CREATE INDEX "ResumeUpload_jobPostId_userId_createdAt_idx" ON "ResumeUpload"("jobPostId", "userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Roles_name_key" ON "Roles"("name");

-- CreateIndex
CREATE INDEX "RoleHierarchy_childRoleId_idx" ON "RoleHierarchy"("childRoleId");

-- CreateIndex
CREATE INDEX "RoleHierarchy_parentRoleId_idx" ON "RoleHierarchy"("parentRoleId");

-- CreateIndex
CREATE UNIQUE INDEX "Permissions_name_key" ON "Permissions"("name");

-- CreateIndex
CREATE INDEX "RolePermissions_permissionId_idx" ON "RolePermissions"("permissionId");

-- CreateIndex
CREATE INDEX "RolePermissions_objectType_objectId_idx" ON "RolePermissions"("objectType", "objectId");

-- CreateIndex
CREATE INDEX "AccessPolicies_subjectType_subjectId_idx" ON "AccessPolicies"("subjectType", "subjectId");

-- CreateIndex
CREATE INDEX "AccessPolicies_objectType_objectId_idx" ON "AccessPolicies"("objectType", "objectId");

-- CreateIndex
CREATE INDEX "AccessPolicies_action_idx" ON "AccessPolicies"("action");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "Interview_applicationId_roundIndex_idx" ON "Interview"("applicationId", "roundIndex");

-- CreateIndex
CREATE INDEX "Interview_status_idx" ON "Interview"("status");

-- CreateIndex
CREATE INDEX "Interview_jobPostId_stageType_idx" ON "Interview"("jobPostId", "stageType");

-- CreateIndex
CREATE INDEX "idx_feedback_unique" ON "InterviewFeedback"("interviewId", "interviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationTest_applicationId_key" ON "ApplicationTest"("applicationId");

-- CreateIndex
CREATE INDEX "AICounts_userId_usageDate_idx" ON "AICounts"("userId", "usageDate");

-- CreateIndex
CREATE INDEX "CVTemplates_createdBy_idx" ON "CVTemplates"("createdBy");

-- CreateIndex
CREATE INDEX "GeneratedCVs_templateId_idx" ON "GeneratedCVs"("templateId");

-- CreateIndex
CREATE INDEX "GeneratedCVs_generatedBy_idx" ON "GeneratedCVs"("generatedBy");

-- CreateIndex
CREATE INDEX "GeneratedCVs_jobDescriptionId_idx" ON "GeneratedCVs"("jobDescriptionId");

-- CreateIndex
CREATE INDEX "GeneratedCVs_createdAt_idx" ON "GeneratedCVs"("createdAt");

-- CreateIndex
CREATE INDEX "ResumeParsing_userId_idx" ON "ResumeParsing"("userId");

-- CreateIndex
CREATE INDEX "JobRecommendations_userId_idx" ON "JobRecommendations"("userId");

-- CreateIndex
CREATE INDEX "JobRecommendations_jobPostId_idx" ON "JobRecommendations"("jobPostId");

-- CreateIndex
CREATE INDEX "JobRecommendations_createdAt_idx" ON "JobRecommendations"("createdAt");

-- CreateIndex
CREATE INDEX "GeneratedRecommendations_recommendationId_idx" ON "GeneratedRecommendations"("recommendationId");

-- CreateIndex
CREATE INDEX "GeneratedRecommendations_createdBy_idx" ON "GeneratedRecommendations"("createdBy");

-- CreateIndex
CREATE INDEX "RecommendationFeedback_recommendationId_userFeedback_idx" ON "RecommendationFeedback"("recommendationId", "userFeedback");

-- CreateIndex
CREATE INDEX "CandidateStage_userId_jobPostId_idx" ON "CandidateStage"("userId", "jobPostId");

-- CreateIndex
CREATE INDEX "CandidateStage_stage_idx" ON "CandidateStage"("stage");

-- CreateIndex
CREATE INDEX "CandidateStage_enteredAt_idx" ON "CandidateStage"("enteredAt");

-- CreateIndex
CREATE INDEX "CandidateSources_userId_idx" ON "CandidateSources"("userId");

-- CreateIndex
CREATE INDEX "CandidateSources_jobPostId_idx" ON "CandidateSources"("jobPostId");

-- CreateIndex
CREATE INDEX "CandidateSources_sourceType_idx" ON "CandidateSources"("sourceType");

-- CreateIndex
CREATE INDEX "CandidateSources_addedAt_idx" ON "CandidateSources"("addedAt");

-- CreateIndex
CREATE INDEX "ApprovalStages_candidateId_idx" ON "ApprovalStages"("candidateId");

-- CreateIndex
CREATE INDEX "ApprovalStages_jobPostId_idx" ON "ApprovalStages"("jobPostId");

-- CreateIndex
CREATE INDEX "ApprovalStages_approvedBy_idx" ON "ApprovalStages"("approvedBy");

-- CreateIndex
CREATE INDEX "ApprovalStages_status_idx" ON "ApprovalStages"("status");

-- CreateIndex
CREATE INDEX "EEOData_userId_idx" ON "EEOData"("userId");

-- CreateIndex
CREATE INDEX "EEOData_jobPostId_idx" ON "EEOData"("jobPostId");

-- CreateIndex
CREATE INDEX "BackgroundChecks_userId_idx" ON "BackgroundChecks"("userId");

-- CreateIndex
CREATE INDEX "BackgroundChecks_jobPostId_idx" ON "BackgroundChecks"("jobPostId");

-- CreateIndex
CREATE INDEX "BackgroundChecks_status_idx" ON "BackgroundChecks"("status");

-- CreateIndex
CREATE INDEX "JobOffers_userId_idx" ON "JobOffers"("userId");

-- CreateIndex
CREATE INDEX "JobOffers_jobPostId_idx" ON "JobOffers"("jobPostId");

-- CreateIndex
CREATE INDEX "JobOffers_status_idx" ON "JobOffers"("status");

-- CreateIndex
CREATE INDEX "AssessmentTests_createdBy_idx" ON "AssessmentTests"("createdBy");

-- CreateIndex
CREATE INDEX "AssessmentTests_createdAt_idx" ON "AssessmentTests"("createdAt");

-- CreateIndex
CREATE INDEX "CandidateTestResults_completedAt_idx" ON "CandidateTestResults"("completedAt");

-- CreateIndex
CREATE INDEX "ProctorLogs_scheduleId_eventTime_idx" ON "ProctorLogs"("scheduleId", "eventTime");

-- CreateIndex
CREATE INDEX "SchedulerNotifications_scheduleId_sendAt_idx" ON "SchedulerNotifications"("scheduleId", "sendAt");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_referrerId_idx" ON "EmployeeReferrals"("referrerId");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_candidateId_idx" ON "EmployeeReferrals"("candidateId");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_jobPostId_idx" ON "EmployeeReferrals"("jobPostId");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_status_idx" ON "EmployeeReferrals"("status");

-- CreateIndex
CREATE INDEX "LearningResources_createdBy_idx" ON "LearningResources"("createdBy");

-- CreateIndex
CREATE INDEX "LearningResources_type_idx" ON "LearningResources"("type");

-- CreateIndex
CREATE INDEX "LearningResources_createdAt_idx" ON "LearningResources"("createdAt");

-- CreateIndex
CREATE INDEX "RecommendationLog_userId_idx" ON "RecommendationLog"("userId");

-- CreateIndex
CREATE INDEX "RecommendationLog_jobPostId_idx" ON "RecommendationLog"("jobPostId");

-- CreateIndex
CREATE UNIQUE INDEX "JobPostEmbeddings_jobPostId_key" ON "JobPostEmbeddings"("jobPostId");

-- CreateIndex
CREATE INDEX "EmailNotificationLogs_userId_queryHash_sentAt_idx" ON "EmailNotificationLogs"("userId", "queryHash", "sentAt");

-- CreateIndex
CREATE INDEX "UserSearchEvents_userId_queryHash_createdAt_idx" ON "UserSearchEvents"("userId", "queryHash", "createdAt");

-- AddForeignKey
ALTER TABLE "Users" ADD CONSTRAINT "Users_userCredentialId_fkey" FOREIGN KEY ("userCredentialId") REFERENCES "UserCredentials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserCredentials" ADD CONSTRAINT "UserCredentials_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthAccounts" ADD CONSTRAINT "fk_oauthaccounts_userid_user" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthAccounts" ADD CONSTRAINT "OAuthAccounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshTokens" ADD CONSTRAINT "fk_refreshtokens_userid_user" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshTokens" ADD CONSTRAINT "RefreshTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailVerificationTokens" ADD CONSTRAINT "fk_emailverify_userid_user" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailVerificationTokens" ADD CONSTRAINT "EmailVerificationTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetTokens" ADD CONSTRAINT "fk_pwdreset_userid_user" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetTokens" ADD CONSTRAINT "PasswordResetTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginAttempts" ADD CONSTRAINT "LoginAttempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySubscription" ADD CONSTRAINT "CompanySubscription_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySubscription" ADD CONSTRAINT "CompanySubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySubscription" ADD CONSTRAINT "CompanySubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_companySubscriptionId_fkey" FOREIGN KEY ("companySubscriptionId") REFERENCES "CompanySubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyReviews" ADD CONSTRAINT "CompanyReviews_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyReviews" ADD CONSTRAINT "CompanyReviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeCompany" ADD CONSTRAINT "EmployeeCompany_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeCompany" ADD CONSTRAINT "EmployeeCompany_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyPartners" ADD CONSTRAINT "fk_cop_companyid_company" FOREIGN KEY ("companyId") REFERENCES "Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyPartners" ADD CONSTRAINT "fk_cop_partnerid_partner" FOREIGN KEY ("partnerId") REFERENCES "Partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Benefit" ADD CONSTRAINT "Benefit_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "BenefitGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobBenefit" ADD CONSTRAINT "JobBenefit_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobBenefit" ADD CONSTRAINT "JobBenefit_benefitId_fkey" FOREIGN KEY ("benefitId") REFERENCES "Benefit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobBenefit" ADD CONSTRAINT "JobBenefit_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "JobDescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobDescriptions" ADD CONSTRAINT "JobDescriptions_jobsId_fkey" FOREIGN KEY ("jobsId") REFERENCES "Jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobDescriptions" ADD CONSTRAINT "JobDescriptions_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosts" ADD CONSTRAINT "JobPosts_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "JobDescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosts" ADD CONSTRAINT "JobPosts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosts" ADD CONSTRAINT "JobPosts_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosts" ADD CONSTRAINT "JobPosts_hiringManagerId_fkey" FOREIGN KEY ("hiringManagerId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosts" ADD CONSTRAINT "JobPosts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPostView" ADD CONSTRAINT "JobPostView_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPostView" ADD CONSTRAINT "JobPostView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPostSave" ADD CONSTRAINT "JobPostSave_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPostSave" ADD CONSTRAINT "JobPostSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRatingAgg" ADD CONSTRAINT "CompanyRatingAgg_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JDReviews" ADD CONSTRAINT "JDReviews_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "JobDescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JDReviews" ADD CONSTRAINT "JDReviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumePersonal" ADD CONSTRAINT "ResumePersonal_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumePersonal" ADD CONSTRAINT "ResumePersonal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeUpload" ADD CONSTRAINT "ResumeUpload_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeUpload" ADD CONSTRAINT "ResumeUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleHierarchy" ADD CONSTRAINT "RoleHierarchy_parentRoleId_fkey" FOREIGN KEY ("parentRoleId") REFERENCES "Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleHierarchy" ADD CONSTRAINT "RoleHierarchy_childRoleId_fkey" FOREIGN KEY ("childRoleId") REFERENCES "Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRoles" ADD CONSTRAINT "UserRoles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserRoles" ADD CONSTRAINT "UserRoles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermissions" ADD CONSTRAINT "RolePermissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermissions" ADD CONSTRAINT "RolePermissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewerAssignment" ADD CONSTRAINT "InterviewerAssignment_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewNote" ADD CONSTRAINT "InterviewNote_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "QuestionBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RubricCriterionTemplate" ADD CONSTRAINT "RubricCriterionTemplate_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "RubricTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationTest" ADD CONSTRAINT "ApplicationTest_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "ResumePersonal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationTest" ADD CONSTRAINT "ApplicationTest_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationTest" ADD CONSTRAINT "ApplicationTest_questionBankId_fkey" FOREIGN KEY ("questionBankId") REFERENCES "QuestionBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationTest" ADD CONSTRAINT "ApplicationTest_rubricTemplateId_fkey" FOREIGN KEY ("rubricTemplateId") REFERENCES "RubricTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageTemplate" ADD CONSTRAINT "StageTemplate_interviewTemplateId_fkey" FOREIGN KEY ("interviewTemplateId") REFERENCES "InterviewTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewQuestionUsage" ADD CONSTRAINT "InterviewQuestionUsage_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewQuestionUsage" ADD CONSTRAINT "InterviewQuestionUsage_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewRecording" ADD CONSTRAINT "InterviewRecording_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AICounts" ADD CONSTRAINT "AICounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CVTemplates" ADD CONSTRAINT "CVTemplates_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedCVs" ADD CONSTRAINT "GeneratedCVs_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CVTemplates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedCVs" ADD CONSTRAINT "GeneratedCVs_generatedBy_fkey" FOREIGN KEY ("generatedBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedCVs" ADD CONSTRAINT "GeneratedCVs_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "JobDescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeParsing" ADD CONSTRAINT "ResumeParsing_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobRecommendations" ADD CONSTRAINT "JobRecommendations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobRecommendations" ADD CONSTRAINT "JobRecommendations_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedRecommendations" ADD CONSTRAINT "GeneratedRecommendations_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "JobRecommendations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeneratedRecommendations" ADD CONSTRAINT "GeneratedRecommendations_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecommendationFeedback" ADD CONSTRAINT "RecommendationFeedback_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "JobRecommendations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateStage" ADD CONSTRAINT "CandidateStage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateStage" ADD CONSTRAINT "CandidateStage_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateSources" ADD CONSTRAINT "CandidateSources_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateSources" ADD CONSTRAINT "CandidateSources_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStages" ADD CONSTRAINT "ApprovalStages_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStages" ADD CONSTRAINT "ApprovalStages_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStages" ADD CONSTRAINT "ApprovalStages_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EEOData" ADD CONSTRAINT "EEOData_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EEOData" ADD CONSTRAINT "EEOData_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundChecks" ADD CONSTRAINT "BackgroundChecks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackgroundChecks" ADD CONSTRAINT "BackgroundChecks_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobOffers" ADD CONSTRAINT "JobOffers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobOffers" ADD CONSTRAINT "JobOffers_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentTests" ADD CONSTRAINT "AssessmentTests_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateTestResults" ADD CONSTRAINT "CandidateTestResults_testId_fkey" FOREIGN KEY ("testId") REFERENCES "AssessmentTests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateTestResults" ADD CONSTRAINT "CandidateTestResults_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateTestResults" ADD CONSTRAINT "CandidateTestResults_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProctorLogs" ADD CONSTRAINT "ProctorLogs_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulerNotifications" ADD CONSTRAINT "SchedulerNotifications_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeReferrals" ADD CONSTRAINT "EmployeeReferrals_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeReferrals" ADD CONSTRAINT "EmployeeReferrals_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeReferrals" ADD CONSTRAINT "EmployeeReferrals_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningResources" ADD CONSTRAINT "LearningResources_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecommendationLog" ADD CONSTRAINT "RecommendationLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecommendationLog" ADD CONSTRAINT "RecommendationLog_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPostEmbeddings" ADD CONSTRAINT "JobPostEmbeddings_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "JobPosts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailNotificationLogs" ADD CONSTRAINT "EmailNotificationLogs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
