CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "public"."SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELED');

-- CreateEnum
CREATE TYPE "public"."PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "public"."ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."PartnershipType" AS ENUM ('STRATEGIC', 'TECHNOLOGY', 'CHANNEL', 'SUPPLIER', 'CUSTOMER', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."JDReviewType" AS ENUM ('DIVERSITY', 'LEGAL', 'BRANDING');

-- CreateEnum
CREATE TYPE "public"."JDReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."AccessLevel" AS ENUM ('READ', 'WRITE', 'DELETE');

-- CreateEnum
CREATE TYPE "public"."InterviewStageType" AS ENUM ('SCREENING', 'TECH', 'HR', 'MANAGER', 'LOOP', 'BAR_RAISING');

-- CreateEnum
CREATE TYPE "public"."InterviewStatus" AS ENUM ('PLANNING', 'SCHEDULED', 'COMPLETED', 'NO_SHOW', 'CANCELLED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "public"."InterviewLocationType" AS ENUM ('ONSITE', 'REMOTE');

-- CreateEnum
CREATE TYPE "public"."MeetingProvider" AS ENUM ('GOOGLE_MEET', 'TEAMS', 'ZOOM', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."PanelRole" AS ENUM ('LEAD', 'SCRIBE', 'OBSERVER');

-- CreateEnum
CREATE TYPE "public"."FeedbackDecision" AS ENUM ('STRONG_YES', 'YES', 'LEANING_NO', 'NO', 'STRONG_NO');

-- CreateEnum
CREATE TYPE "public"."NoteVisibility" AS ENUM ('INTERNAL', 'TEAM');

-- CreateEnum
CREATE TYPE "public"."ReminderType" AS ENUM ('BEFORE_START', 'FEEDBACK_DUE');

-- CreateEnum
CREATE TYPE "public"."UserRecommendationFeedback" AS ENUM ('LIKE', 'DISLIKE', 'IGNORED', 'APPLIED');

-- CreateEnum
CREATE TYPE "public"."ApprovalType" AS ENUM ('OFFER', 'SALARY', 'BACKGROUND_CHECK');

-- CreateEnum
CREATE TYPE "public"."ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."BackgroundCheckStatus" AS ENUM ('PENDING', 'CLEAR', 'FLAGGED');

-- CreateEnum
CREATE TYPE "public"."JobOfferStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "public"."ReferralStatus" AS ENUM ('PENDING', 'HIRED', 'REJECTED');

-- CreateTable
CREATE TABLE "public"."Users" (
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
    "summaryPersonal" VARCHAR(50),
    "addedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedDate" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),
    "userCredentialId" INTEGER,

    CONSTRAINT "Users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UserCredentials" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "passwordHash" TEXT,
    "passwordUpdated" TIMESTAMP(3),
    "twoFAEnabled" BOOLEAN NOT NULL DEFAULT false,
    "twoFASecret" TEXT,

    CONSTRAINT "UserCredentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OAuthAccounts" (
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
CREATE TABLE "public"."RefreshTokens" (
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
CREATE TABLE "public"."EmailVerificationTokens" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailVerificationTokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PasswordResetTokens" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordResetTokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."LoginAttempts" (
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
CREATE TABLE "public"."Plan" (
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
CREATE TABLE "public"."CompanySubscription" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "companyId" INTEGER NOT NULL,
    "planId" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "public"."SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "jobPostsRemaining" INTEGER NOT NULL,
    "autoRenew" BOOLEAN NOT NULL DEFAULT false,
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Payment" (
    "id" SERIAL NOT NULL,
    "companySubscriptionId" INTEGER,
    "provider" TEXT NOT NULL,
    "providerPaymentId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "public"."PaymentStatus" NOT NULL,
    "paidAt" TIMESTAMP(3),
    "raw" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Companies" (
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
CREATE TABLE "public"."CompanyReviews" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "reviewerId" INTEGER NOT NULL,
    "rating" SMALLINT,
    "title" TEXT,
    "content" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedDate" TIMESTAMP(3),
    "status" "public"."ReviewStatus",

    CONSTRAINT "CompanyReviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EmployeeCompany" (
    "userId" INTEGER NOT NULL,
    "companyId" INTEGER NOT NULL,
    "roleInCompany" TEXT,

    CONSTRAINT "EmployeeCompany_pkey" PRIMARY KEY ("userId","companyId")
);

-- CreateTable
CREATE TABLE "public"."Partners" (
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
CREATE TABLE "public"."CompanyPartners" (
    "companyId" INTEGER NOT NULL,
    "partnerId" INTEGER NOT NULL,
    "partnership" "public"."PartnershipType",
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
CREATE TABLE "public"."Jobs" (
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
CREATE TABLE "public"."BenefitGroup" (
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
CREATE TABLE "public"."Benefit" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Benefit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."JobBenefit" (
    "jobId" INTEGER NOT NULL,
    "benefitId" INTEGER NOT NULL,
    "jobDescriptionId" INTEGER,

    CONSTRAINT "JobBenefit_pkey" PRIMARY KEY ("jobId","benefitId")
);

-- CreateTable
CREATE TABLE "public"."JobDescriptions" (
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
CREATE TABLE "public"."JobPosts" (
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
CREATE TABLE "public"."JobPostView" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "userId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobPostView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."JobPostSave" (
    "id" SERIAL NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobPostSave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CompanyRatingAgg" (
    "companyId" INTEGER NOT NULL,
    "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyRatingAgg_pkey" PRIMARY KEY ("companyId")
);

-- CreateTable
CREATE TABLE "public"."JDReviews" (
    "jobDescriptionId" INTEGER NOT NULL,
    "reviewerId" INTEGER NOT NULL,
    "reviewType" "public"."JDReviewType",
    "status" "public"."JDReviewStatus",
    "comments" TEXT,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "JDReviews_pkey" PRIMARY KEY ("jobDescriptionId","reviewerId")
);

-- CreateTable
CREATE TABLE "public"."ResumePersonal" (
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
CREATE TABLE "public"."Roles" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(50),

    CONSTRAINT "Roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RoleHierarchy" (
    "parentRoleId" INTEGER NOT NULL,
    "childRoleId" INTEGER NOT NULL,

    CONSTRAINT "RoleHierarchy_pkey" PRIMARY KEY ("parentRoleId","childRoleId")
);

-- CreateTable
CREATE TABLE "public"."UserRoles" (
    "userId" INTEGER NOT NULL,
    "roleId" INTEGER NOT NULL,
    "context" JSONB,

    CONSTRAINT "UserRoles_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "public"."Permissions" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100),
    "description" TEXT,

    CONSTRAINT "Permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RolePermissions" (
    "roleId" INTEGER NOT NULL,
    "permissionId" INTEGER NOT NULL,
    "objectType" TEXT NOT NULL,
    "objectId" INTEGER NOT NULL,
    "accessLevel" "public"."AccessLevel",

    CONSTRAINT "RolePermissions_pkey" PRIMARY KEY ("roleId","permissionId","objectType","objectId")
);

-- CreateTable
CREATE TABLE "public"."AccessPolicies" (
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
CREATE TABLE "public"."AuditLog" (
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
CREATE TABLE "public"."Interview" (
    "id" SERIAL NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "jobPostId" INTEGER,
    "stageType" "public"."InterviewStageType" NOT NULL,
    "roundIndex" INTEGER NOT NULL DEFAULT 1,
    "status" "public"."InterviewStatus" NOT NULL,
    "scheduledStart" TIMESTAMP(3),
    "scheduledEnd" TIMESTAMP(3),
    "timezone" TEXT,
    "locationType" "public"."InterviewLocationType" NOT NULL,
    "locationAddress" TEXT,
    "meetingProvider" "public"."MeetingProvider",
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
CREATE TABLE "public"."InterviewerAssignment" (
    "interviewId" INTEGER NOT NULL,
    "interviewerId" INTEGER NOT NULL,
    "role" "public"."PanelRole" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "InterviewerAssignment_pkey" PRIMARY KEY ("interviewId","interviewerId")
);

-- CreateTable
CREATE TABLE "public"."InterviewFeedback" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "interviewerId" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "lockVisible" BOOLEAN NOT NULL DEFAULT false,
    "overall" INTEGER,
    "ratingsJson" JSONB,
    "reasons" TEXT,
    "recommendation" "public"."FeedbackDecision",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" INTEGER,

    CONSTRAINT "InterviewFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."InterviewNote" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "atSecond" INTEGER,
    "visibility" "public"."NoteVisibility" NOT NULL DEFAULT 'INTERNAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."QuestionBank" (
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
CREATE TABLE "public"."Question" (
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
CREATE TABLE "public"."RubricTemplate" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "scaleMax" INTEGER NOT NULL DEFAULT 4,
    "language" TEXT,

    CONSTRAINT "RubricTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RubricCriterionTemplate" (
    "id" SERIAL NOT NULL,
    "rubricId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "examples" TEXT,

    CONSTRAINT "RubricCriterionTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ApplicationTest" (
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
CREATE TABLE "public"."InterviewTemplate" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "jobPostId" INTEGER,
    "roleTag" TEXT,
    "timeSLAHours" INTEGER,

    CONSTRAINT "InterviewTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."StageTemplate" (
    "id" SERIAL NOT NULL,
    "interviewTemplateId" INTEGER NOT NULL,
    "stageType" "public"."InterviewStageType" NOT NULL,
    "name" TEXT NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "rubricId" INTEGER,
    "questionBankId" INTEGER,
    "interviewerCount" INTEGER,
    "anonymize" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."InterviewQuestionUsage" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "questionId" INTEGER NOT NULL,
    "orderIndex" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "InterviewQuestionUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CandidatePortalToken" (
    "token" TEXT NOT NULL,
    "applicationId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidatePortalToken_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "public"."InterviewRecording" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "provider" "public"."MeetingProvider" NOT NULL,
    "fileUrl" VARCHAR(2048) NOT NULL,
    "transcriptUrl" VARCHAR(2048),
    "speakerDiarization" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InterviewRecording_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."InterviewReminder" (
    "id" SERIAL NOT NULL,
    "interviewId" INTEGER NOT NULL,
    "type" "public"."ReminderType" NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "InterviewReminder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AICounts" (
    "userId" INTEGER NOT NULL,
    "usageType" TEXT NOT NULL,
    "usageDate" TIMESTAMP(3) NOT NULL,
    "details" JSONB,

    CONSTRAINT "AICounts_pkey" PRIMARY KEY ("userId","usageType","usageDate")
);

-- CreateTable
CREATE TABLE "public"."CVTemplates" (
    "id" SERIAL NOT NULL,
    "name" TEXT,
    "templateFile" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CVTemplates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GeneratedCVs" (
    "id" SERIAL NOT NULL,
    "templateId" INTEGER NOT NULL,
    "generatedBy" INTEGER NOT NULL,
    "jobDescriptionId" INTEGER NOT NULL,
    "content" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedCVs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ResumeParsing" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "parsedData" JSONB,
    "parsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResumeParsing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."JobRecommendations" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER,
    "score" DECIMAL(10,4),
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobRecommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GeneratedRecommendations" (
    "id" SERIAL NOT NULL,
    "recommendationId" INTEGER NOT NULL,
    "content" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedRecommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RecommendationFeedback" (
    "recommendationId" INTEGER NOT NULL,
    "userFeedback" "public"."UserRecommendationFeedback" NOT NULL,
    "feedbackAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationFeedback_pkey" PRIMARY KEY ("recommendationId","userFeedback","feedbackAt")
);

-- CreateTable
CREATE TABLE "public"."CandidateStage" (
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
CREATE TABLE "public"."CandidateSources" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "sourceType" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidateSources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ApprovalStages" (
    "id" SERIAL NOT NULL,
    "candidateId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "approvalType" "public"."ApprovalType",
    "approvedBy" INTEGER NOT NULL,
    "status" "public"."ApprovalStatus",
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "ApprovalStages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EEOData" (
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
CREATE TABLE "public"."BackgroundChecks" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "status" "public"."BackgroundCheckStatus",
    "reportLink" TEXT,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "BackgroundChecks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."JobOffers" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "public"."JobOfferStatus",
    "acceptedAt" TIMESTAMP(3),

    CONSTRAINT "JobOffers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AssessmentTests" (
    "id" SERIAL NOT NULL,
    "name" TEXT,
    "description" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentTests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CandidateTestResults" (
    "testId" INTEGER NOT NULL,
    "candidateId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "score" DECIMAL(10,2),
    "resultData" JSONB,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CandidateTestResults_pkey" PRIMARY KEY ("testId","candidateId","jobPostId")
);

-- CreateTable
CREATE TABLE "public"."ProctorLogs" (
    "scheduleId" INTEGER NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" JSONB,

    CONSTRAINT "ProctorLogs_pkey" PRIMARY KEY ("scheduleId","eventTime","eventType")
);

-- CreateTable
CREATE TABLE "public"."SchedulerNotifications" (
    "scheduleId" INTEGER NOT NULL,
    "sendAt" TIMESTAMP(3) NOT NULL,
    "channel" TEXT,
    "status" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchedulerNotifications_pkey" PRIMARY KEY ("scheduleId","sendAt")
);

-- CreateTable
CREATE TABLE "public"."EmployeeReferrals" (
    "id" SERIAL NOT NULL,
    "referrerId" INTEGER NOT NULL,
    "candidateId" INTEGER NOT NULL,
    "jobPostId" INTEGER NOT NULL,
    "referralLink" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "public"."ReferralStatus",
    "rewardPaid" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EmployeeReferrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."LearningResources" (
    "id" SERIAL NOT NULL,
    "title" TEXT,
    "url" TEXT,
    "type" TEXT,
    "createdBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningResources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Users_email_key" ON "public"."Users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserCredentials_userId_key" ON "public"."UserCredentials"("userId");

-- CreateIndex
CREATE INDEX "OAuthAccounts_userId_idx" ON "public"."OAuthAccounts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "uq_oauth_provider_providerAccountId" ON "public"."OAuthAccounts"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshTokens_token_key" ON "public"."RefreshTokens"("token");

-- CreateIndex
CREATE INDEX "idx_refresh_userid" ON "public"."RefreshTokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationTokens_token_key" ON "public"."EmailVerificationTokens"("token");

-- CreateIndex
CREATE INDEX "idx_emailverify_userid" ON "public"."EmailVerificationTokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetTokens_token_key" ON "public"."PasswordResetTokens"("token");

-- CreateIndex
CREATE INDEX "idx_pwdreset_userid" ON "public"."PasswordResetTokens"("userId");

-- CreateIndex
CREATE INDEX "LoginAttempts_email_idx" ON "public"."LoginAttempts"("email");

-- CreateIndex
CREATE INDEX "LoginAttempts_userId_idx" ON "public"."LoginAttempts"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_code_key" ON "public"."Plan"("code");

-- CreateIndex
CREATE INDEX "CompanySubscription_companyId_status_endsAt_idx" ON "public"."CompanySubscription"("companyId", "status", "endsAt");

-- CreateIndex
CREATE INDEX "payment_provider_lookup" ON "public"."Payment"("provider", "providerPaymentId");

-- CreateIndex
CREATE INDEX "CompanyReviews_companyId_idx" ON "public"."CompanyReviews"("companyId");

-- CreateIndex
CREATE INDEX "CompanyReviews_reviewerId_idx" ON "public"."CompanyReviews"("reviewerId");

-- CreateIndex
CREATE INDEX "idx_partners_name" ON "public"."Partners"("name");

-- CreateIndex
CREATE INDEX "idx_cop_partnerid" ON "public"."CompanyPartners"("partnerId");

-- CreateIndex
CREATE INDEX "idx_cop_companyid" ON "public"."CompanyPartners"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "BenefitGroup_code_key" ON "public"."BenefitGroup"("code");

-- CreateIndex
CREATE INDEX "JobDescriptions_jobsId_idx" ON "public"."JobDescriptions"("jobsId");

-- CreateIndex
CREATE INDEX "JobDescriptions_createdBy_idx" ON "public"."JobDescriptions"("createdBy");

-- CreateIndex
CREATE INDEX "JobPosts_companyId_idx" ON "public"."JobPosts"("companyId");

-- CreateIndex
CREATE INDEX "JobPosts_recruiterId_idx" ON "public"."JobPosts"("recruiterId");

-- CreateIndex
CREATE INDEX "JobPosts_hiringManagerId_idx" ON "public"."JobPosts"("hiringManagerId");

-- CreateIndex
CREATE INDEX "JobPosts_status_idx" ON "public"."JobPosts"("status");

-- CreateIndex
CREATE INDEX "JobPostView_jobPostId_idx" ON "public"."JobPostView"("jobPostId");

-- CreateIndex
CREATE INDEX "JobPostView_userId_idx" ON "public"."JobPostView"("userId");

-- CreateIndex
CREATE INDEX "JobPostView_createdAt_idx" ON "public"."JobPostView"("createdAt");

-- CreateIndex
CREATE INDEX "JobPostSave_jobPostId_idx" ON "public"."JobPostSave"("jobPostId");

-- CreateIndex
CREATE INDEX "JobPostSave_userId_idx" ON "public"."JobPostSave"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "JobPostSave_jobPostId_userId_key" ON "public"."JobPostSave"("jobPostId", "userId");

-- CreateIndex
CREATE INDEX "JDReviews_status_idx" ON "public"."JDReviews"("status");

-- CreateIndex
CREATE INDEX "ResumePersonal_jobPostId_idx" ON "public"."ResumePersonal"("jobPostId");

-- CreateIndex
CREATE INDEX "ResumePersonal_userId_idx" ON "public"."ResumePersonal"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Roles_name_key" ON "public"."Roles"("name");

-- CreateIndex
CREATE INDEX "RoleHierarchy_childRoleId_idx" ON "public"."RoleHierarchy"("childRoleId");

-- CreateIndex
CREATE INDEX "RoleHierarchy_parentRoleId_idx" ON "public"."RoleHierarchy"("parentRoleId");

-- CreateIndex
CREATE UNIQUE INDEX "Permissions_name_key" ON "public"."Permissions"("name");

-- CreateIndex
CREATE INDEX "RolePermissions_permissionId_idx" ON "public"."RolePermissions"("permissionId");

-- CreateIndex
CREATE INDEX "RolePermissions_objectType_objectId_idx" ON "public"."RolePermissions"("objectType", "objectId");

-- CreateIndex
CREATE INDEX "AccessPolicies_subjectType_subjectId_idx" ON "public"."AccessPolicies"("subjectType", "subjectId");

-- CreateIndex
CREATE INDEX "AccessPolicies_objectType_objectId_idx" ON "public"."AccessPolicies"("objectType", "objectId");

-- CreateIndex
CREATE INDEX "AccessPolicies_action_idx" ON "public"."AccessPolicies"("action");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "public"."AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "public"."AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "public"."AuditLog"("action");

-- CreateIndex
CREATE INDEX "Interview_applicationId_roundIndex_idx" ON "public"."Interview"("applicationId", "roundIndex");

-- CreateIndex
CREATE INDEX "Interview_status_idx" ON "public"."Interview"("status");

-- CreateIndex
CREATE INDEX "Interview_jobPostId_stageType_idx" ON "public"."Interview"("jobPostId", "stageType");

-- CreateIndex
CREATE INDEX "idx_feedback_unique" ON "public"."InterviewFeedback"("interviewId", "interviewerId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationTest_applicationId_key" ON "public"."ApplicationTest"("applicationId");

-- CreateIndex
CREATE INDEX "AICounts_userId_usageDate_idx" ON "public"."AICounts"("userId", "usageDate");

-- CreateIndex
CREATE INDEX "CVTemplates_createdBy_idx" ON "public"."CVTemplates"("createdBy");

-- CreateIndex
CREATE INDEX "GeneratedCVs_templateId_idx" ON "public"."GeneratedCVs"("templateId");

-- CreateIndex
CREATE INDEX "GeneratedCVs_generatedBy_idx" ON "public"."GeneratedCVs"("generatedBy");

-- CreateIndex
CREATE INDEX "GeneratedCVs_jobDescriptionId_idx" ON "public"."GeneratedCVs"("jobDescriptionId");

-- CreateIndex
CREATE INDEX "GeneratedCVs_createdAt_idx" ON "public"."GeneratedCVs"("createdAt");

-- CreateIndex
CREATE INDEX "ResumeParsing_userId_idx" ON "public"."ResumeParsing"("userId");

-- CreateIndex
CREATE INDEX "JobRecommendations_userId_idx" ON "public"."JobRecommendations"("userId");

-- CreateIndex
CREATE INDEX "JobRecommendations_jobPostId_idx" ON "public"."JobRecommendations"("jobPostId");

-- CreateIndex
CREATE INDEX "JobRecommendations_createdAt_idx" ON "public"."JobRecommendations"("createdAt");

-- CreateIndex
CREATE INDEX "GeneratedRecommendations_recommendationId_idx" ON "public"."GeneratedRecommendations"("recommendationId");

-- CreateIndex
CREATE INDEX "GeneratedRecommendations_createdBy_idx" ON "public"."GeneratedRecommendations"("createdBy");

-- CreateIndex
CREATE INDEX "RecommendationFeedback_recommendationId_userFeedback_idx" ON "public"."RecommendationFeedback"("recommendationId", "userFeedback");

-- CreateIndex
CREATE INDEX "CandidateStage_userId_jobPostId_idx" ON "public"."CandidateStage"("userId", "jobPostId");

-- CreateIndex
CREATE INDEX "CandidateStage_stage_idx" ON "public"."CandidateStage"("stage");

-- CreateIndex
CREATE INDEX "CandidateStage_enteredAt_idx" ON "public"."CandidateStage"("enteredAt");

-- CreateIndex
CREATE INDEX "CandidateSources_userId_idx" ON "public"."CandidateSources"("userId");

-- CreateIndex
CREATE INDEX "CandidateSources_jobPostId_idx" ON "public"."CandidateSources"("jobPostId");

-- CreateIndex
CREATE INDEX "CandidateSources_sourceType_idx" ON "public"."CandidateSources"("sourceType");

-- CreateIndex
CREATE INDEX "CandidateSources_addedAt_idx" ON "public"."CandidateSources"("addedAt");

-- CreateIndex
CREATE INDEX "ApprovalStages_candidateId_idx" ON "public"."ApprovalStages"("candidateId");

-- CreateIndex
CREATE INDEX "ApprovalStages_jobPostId_idx" ON "public"."ApprovalStages"("jobPostId");

-- CreateIndex
CREATE INDEX "ApprovalStages_approvedBy_idx" ON "public"."ApprovalStages"("approvedBy");

-- CreateIndex
CREATE INDEX "ApprovalStages_status_idx" ON "public"."ApprovalStages"("status");

-- CreateIndex
CREATE INDEX "EEOData_userId_idx" ON "public"."EEOData"("userId");

-- CreateIndex
CREATE INDEX "EEOData_jobPostId_idx" ON "public"."EEOData"("jobPostId");

-- CreateIndex
CREATE INDEX "BackgroundChecks_userId_idx" ON "public"."BackgroundChecks"("userId");

-- CreateIndex
CREATE INDEX "BackgroundChecks_jobPostId_idx" ON "public"."BackgroundChecks"("jobPostId");

-- CreateIndex
CREATE INDEX "BackgroundChecks_status_idx" ON "public"."BackgroundChecks"("status");

-- CreateIndex
CREATE INDEX "JobOffers_userId_idx" ON "public"."JobOffers"("userId");

-- CreateIndex
CREATE INDEX "JobOffers_jobPostId_idx" ON "public"."JobOffers"("jobPostId");

-- CreateIndex
CREATE INDEX "JobOffers_status_idx" ON "public"."JobOffers"("status");

-- CreateIndex
CREATE INDEX "AssessmentTests_createdBy_idx" ON "public"."AssessmentTests"("createdBy");

-- CreateIndex
CREATE INDEX "AssessmentTests_createdAt_idx" ON "public"."AssessmentTests"("createdAt");

-- CreateIndex
CREATE INDEX "CandidateTestResults_completedAt_idx" ON "public"."CandidateTestResults"("completedAt");

-- CreateIndex
CREATE INDEX "ProctorLogs_scheduleId_eventTime_idx" ON "public"."ProctorLogs"("scheduleId", "eventTime");

-- CreateIndex
CREATE INDEX "SchedulerNotifications_scheduleId_sendAt_idx" ON "public"."SchedulerNotifications"("scheduleId", "sendAt");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_referrerId_idx" ON "public"."EmployeeReferrals"("referrerId");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_candidateId_idx" ON "public"."EmployeeReferrals"("candidateId");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_jobPostId_idx" ON "public"."EmployeeReferrals"("jobPostId");

-- CreateIndex
CREATE INDEX "EmployeeReferrals_status_idx" ON "public"."EmployeeReferrals"("status");

-- CreateIndex
CREATE INDEX "LearningResources_createdBy_idx" ON "public"."LearningResources"("createdBy");

-- CreateIndex
CREATE INDEX "LearningResources_type_idx" ON "public"."LearningResources"("type");

-- CreateIndex
CREATE INDEX "LearningResources_createdAt_idx" ON "public"."LearningResources"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."Users" ADD CONSTRAINT "Users_userCredentialId_fkey" FOREIGN KEY ("userCredentialId") REFERENCES "public"."UserCredentials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserCredentials" ADD CONSTRAINT "UserCredentials_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OAuthAccounts" ADD CONSTRAINT "fk_oauthaccounts_userid_user" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OAuthAccounts" ADD CONSTRAINT "OAuthAccounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RefreshTokens" ADD CONSTRAINT "fk_refreshtokens_userid_user" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RefreshTokens" ADD CONSTRAINT "RefreshTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmailVerificationTokens" ADD CONSTRAINT "fk_emailverify_userid_user" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmailVerificationTokens" ADD CONSTRAINT "EmailVerificationTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PasswordResetTokens" ADD CONSTRAINT "fk_pwdreset_userid_user" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PasswordResetTokens" ADD CONSTRAINT "PasswordResetTokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LoginAttempts" ADD CONSTRAINT "LoginAttempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanySubscription" ADD CONSTRAINT "CompanySubscription_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanySubscription" ADD CONSTRAINT "CompanySubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "public"."Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanySubscription" ADD CONSTRAINT "CompanySubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Payment" ADD CONSTRAINT "Payment_companySubscriptionId_fkey" FOREIGN KEY ("companySubscriptionId") REFERENCES "public"."CompanySubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanyReviews" ADD CONSTRAINT "CompanyReviews_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanyReviews" ADD CONSTRAINT "CompanyReviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmployeeCompany" ADD CONSTRAINT "EmployeeCompany_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmployeeCompany" ADD CONSTRAINT "EmployeeCompany_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanyPartners" ADD CONSTRAINT "fk_cop_companyid_company" FOREIGN KEY ("companyId") REFERENCES "public"."Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanyPartners" ADD CONSTRAINT "fk_cop_partnerid_partner" FOREIGN KEY ("partnerId") REFERENCES "public"."Partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Benefit" ADD CONSTRAINT "Benefit_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "public"."BenefitGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobBenefit" ADD CONSTRAINT "JobBenefit_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "public"."Jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobBenefit" ADD CONSTRAINT "JobBenefit_benefitId_fkey" FOREIGN KEY ("benefitId") REFERENCES "public"."Benefit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobBenefit" ADD CONSTRAINT "JobBenefit_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "public"."JobDescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobDescriptions" ADD CONSTRAINT "JobDescriptions_jobsId_fkey" FOREIGN KEY ("jobsId") REFERENCES "public"."Jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobDescriptions" ADD CONSTRAINT "JobDescriptions_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPosts" ADD CONSTRAINT "JobPosts_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "public"."JobDescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPosts" ADD CONSTRAINT "JobPosts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."Companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPosts" ADD CONSTRAINT "JobPosts_recruiterId_fkey" FOREIGN KEY ("recruiterId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPosts" ADD CONSTRAINT "JobPosts_hiringManagerId_fkey" FOREIGN KEY ("hiringManagerId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPosts" ADD CONSTRAINT "JobPosts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPostView" ADD CONSTRAINT "JobPostView_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPostView" ADD CONSTRAINT "JobPostView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPostSave" ADD CONSTRAINT "JobPostSave_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobPostSave" ADD CONSTRAINT "JobPostSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CompanyRatingAgg" ADD CONSTRAINT "CompanyRatingAgg_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "public"."Companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JDReviews" ADD CONSTRAINT "JDReviews_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "public"."JobDescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JDReviews" ADD CONSTRAINT "JDReviews_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ResumePersonal" ADD CONSTRAINT "ResumePersonal_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ResumePersonal" ADD CONSTRAINT "ResumePersonal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RoleHierarchy" ADD CONSTRAINT "RoleHierarchy_parentRoleId_fkey" FOREIGN KEY ("parentRoleId") REFERENCES "public"."Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RoleHierarchy" ADD CONSTRAINT "RoleHierarchy_childRoleId_fkey" FOREIGN KEY ("childRoleId") REFERENCES "public"."Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserRoles" ADD CONSTRAINT "UserRoles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserRoles" ADD CONSTRAINT "UserRoles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RolePermissions" ADD CONSTRAINT "RolePermissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "public"."Roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RolePermissions" ADD CONSTRAINT "RolePermissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "public"."Permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Interview" ADD CONSTRAINT "Interview_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Interview" ADD CONSTRAINT "Interview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewerAssignment" ADD CONSTRAINT "InterviewerAssignment_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewNote" ADD CONSTRAINT "InterviewNote_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Question" ADD CONSTRAINT "Question_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "public"."QuestionBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RubricCriterionTemplate" ADD CONSTRAINT "RubricCriterionTemplate_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "public"."RubricTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApplicationTest" ADD CONSTRAINT "ApplicationTest_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "public"."ResumePersonal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApplicationTest" ADD CONSTRAINT "ApplicationTest_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApplicationTest" ADD CONSTRAINT "ApplicationTest_questionBankId_fkey" FOREIGN KEY ("questionBankId") REFERENCES "public"."QuestionBank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApplicationTest" ADD CONSTRAINT "ApplicationTest_rubricTemplateId_fkey" FOREIGN KEY ("rubricTemplateId") REFERENCES "public"."RubricTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."StageTemplate" ADD CONSTRAINT "StageTemplate_interviewTemplateId_fkey" FOREIGN KEY ("interviewTemplateId") REFERENCES "public"."InterviewTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewQuestionUsage" ADD CONSTRAINT "InterviewQuestionUsage_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewQuestionUsage" ADD CONSTRAINT "InterviewQuestionUsage_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "public"."Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InterviewRecording" ADD CONSTRAINT "InterviewRecording_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AICounts" ADD CONSTRAINT "AICounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CVTemplates" ADD CONSTRAINT "CVTemplates_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeneratedCVs" ADD CONSTRAINT "GeneratedCVs_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "public"."CVTemplates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeneratedCVs" ADD CONSTRAINT "GeneratedCVs_generatedBy_fkey" FOREIGN KEY ("generatedBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeneratedCVs" ADD CONSTRAINT "GeneratedCVs_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "public"."JobDescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ResumeParsing" ADD CONSTRAINT "ResumeParsing_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobRecommendations" ADD CONSTRAINT "JobRecommendations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobRecommendations" ADD CONSTRAINT "JobRecommendations_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeneratedRecommendations" ADD CONSTRAINT "GeneratedRecommendations_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "public"."JobRecommendations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GeneratedRecommendations" ADD CONSTRAINT "GeneratedRecommendations_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RecommendationFeedback" ADD CONSTRAINT "RecommendationFeedback_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "public"."JobRecommendations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateStage" ADD CONSTRAINT "CandidateStage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateStage" ADD CONSTRAINT "CandidateStage_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateSources" ADD CONSTRAINT "CandidateSources_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateSources" ADD CONSTRAINT "CandidateSources_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApprovalStages" ADD CONSTRAINT "ApprovalStages_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApprovalStages" ADD CONSTRAINT "ApprovalStages_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApprovalStages" ADD CONSTRAINT "ApprovalStages_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EEOData" ADD CONSTRAINT "EEOData_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EEOData" ADD CONSTRAINT "EEOData_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BackgroundChecks" ADD CONSTRAINT "BackgroundChecks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BackgroundChecks" ADD CONSTRAINT "BackgroundChecks_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobOffers" ADD CONSTRAINT "JobOffers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."JobOffers" ADD CONSTRAINT "JobOffers_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AssessmentTests" ADD CONSTRAINT "AssessmentTests_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateTestResults" ADD CONSTRAINT "CandidateTestResults_testId_fkey" FOREIGN KEY ("testId") REFERENCES "public"."AssessmentTests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateTestResults" ADD CONSTRAINT "CandidateTestResults_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CandidateTestResults" ADD CONSTRAINT "CandidateTestResults_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProctorLogs" ADD CONSTRAINT "ProctorLogs_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SchedulerNotifications" ADD CONSTRAINT "SchedulerNotifications_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "public"."Interview"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmployeeReferrals" ADD CONSTRAINT "EmployeeReferrals_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmployeeReferrals" ADD CONSTRAINT "EmployeeReferrals_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmployeeReferrals" ADD CONSTRAINT "EmployeeReferrals_jobPostId_fkey" FOREIGN KEY ("jobPostId") REFERENCES "public"."JobPosts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LearningResources" ADD CONSTRAINT "LearningResources_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "public"."Users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
