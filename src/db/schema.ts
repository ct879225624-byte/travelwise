import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => instant("created_at").notNull().defaultNow();
const updatedAt = () => instant("updated_at").notNull().defaultNow();

export const programKind = pgEnum("program_kind", ["hotel", "airline", "bank"]);
export const publicationStatus = pgEnum("publication_status", ["draft", "pending_review", "published", "withdrawn", "archived"]);
export const verificationStatus = pgEnum("verification_status", ["official_verified", "community", "unverified", "conflict", "reverify"]);
export const lifecycleStatus = pgEnum("lifecycle_status", ["scheduled", "active", "ended", "archived", "unknown"]);
export const sourceKind = pgEnum("source_kind", ["official", "community", "other"]);
export const qualification = pgEnum("qualification", ["unknown", "verified", "ineligible"]);
export const stacking = pgEnum("stacking", ["unknown", "allowed", "disallowed"]);
export const actionStatus = pgEnum("action_status", ["saved", "participating", "awaiting_reward", "completed", "cancelled"]);

export const programs = pgTable("programs", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(), kind: programKind("kind").notNull(),
  pointsName: text("points_name").notNull(), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [check("program_code_format", sql`${t.code} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)]);

export const rules = pgTable("rules", {
  id: id(), programId: uuid("program_id").notNull().references(() => programs.id), code: text("code").notNull(),
  name: text("name").notNull(), type: text("type").notNull().default("general"), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [unique("rule_program_code").on(t.programId, t.code), unique("rule_id_program").on(t.id, t.programId)]);

export const ruleVersions = pgTable("rule_versions", {
  id: id(), ruleId: uuid("rule_id").notNull(), programId: uuid("program_id").notNull(), version: integer("version").notNull(),
  terms: jsonb("terms").$type<string[]>().notNull(), structuredContent: jsonb("structured_content").$type<Record<string, unknown>>().notNull().default({}),
  applicability: jsonb("applicability").$type<string[]>().notNull().default([]), validFrom: instant("valid_from").notNull(),
  validUntil: instant("valid_until"), timeZone: text("time_zone").notNull(),
  verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
  publicationStatus: publicationStatus("publication_status").notNull().default("draft"),
  revisionReason: text("revision_reason").notNull().default("首次录入"), publishedAt: instant("published_at"),
  isDemo: boolean("is_demo").notNull().default(false), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ columns: [t.ruleId, t.programId], foreignColumns: [rules.id, rules.programId], name: "version_rule_program_fk" }),
  unique("rule_version_number").on(t.ruleId, t.version), unique("version_id_program").on(t.id, t.programId),
  check("version_positive", sql`${t.version} > 0`), check("version_valid_range", sql`${t.validUntil} IS NULL OR ${t.validUntil} > ${t.validFrom}`),
  check("version_terms_array", sql`jsonb_typeof(${t.terms}) = 'array'`), check("version_applicability_array", sql`jsonb_typeof(${t.applicability}) = 'array'`),
  check("version_timezone", sql`${t.timeZone} = 'UTC' OR ${t.timeZone} ~ '^[A-Za-z_]+(/[A-Za-z0-9_+.-]+)+$'`),
]);

export const promotions = pgTable("promotions", {
  id: id(), programId: uuid("program_id").notNull().references(() => programs.id), ruleVersionId: uuid("rule_version_id"),
  slug: text("slug").notNull().unique(), title: text("title").notNull(), summary: text("summary").notNull(),
  category: text("category").notNull(), platform: text("platform").notNull().default("锦江荟"),
  publicationStatus: publicationStatus("publication_status").notNull().default("draft"),
  lifecycleStatus: lifecycleStatus("lifecycle_status").notNull().default("unknown"),
  verificationStatus: verificationStatus("verification_status").notNull().default("unverified"),
  isSuspended: boolean("is_suspended").notNull().default(false), isDemo: boolean("is_demo").notNull().default(false),
  eligibility: jsonb("eligibility").$type<string[]>().notNull().default([]), rewardType: text("reward_type"),
  rewardAmount: bigint("reward_amount", { mode: "bigint" }), rewardUnit: text("reward_unit"),
  enrollmentStartsAt: instant("enrollment_starts_at"), enrollmentEndsAt: instant("enrollment_ends_at"),
  startsAt: instant("starts_at"), endsAt: instant("ends_at"), bookingStartsAt: instant("booking_starts_at"),
  bookingEndsAt: instant("booking_ends_at"), stayStartsAt: instant("stay_starts_at"), stayEndsAt: instant("stay_ends_at"),
  claimStartsAt: instant("claim_starts_at"), claimEndsAt: instant("claim_ends_at"), otherDeadlineAt: instant("other_deadline_at"),
  timeZone: text("time_zone").notNull(), brands: jsonb("brands").$type<string[]>().notNull().default([]),
  channels: jsonb("channels").$type<string[]>().notNull().default([]), regions: jsonb("regions").$type<string[]>().notNull().default([]),
  steps: jsonb("steps").$type<string[]>().notNull().default([]), notes: jsonb("notes").$type<string[]>().notNull().default([]),
  qualification: qualification("qualification").notNull().default("unknown"), stacking: stacking("stacking").notNull().default("unknown"),
  publishedAt: instant("published_at"), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ columns: [t.ruleVersionId, t.programId], foreignColumns: [ruleVersions.id, ruleVersions.programId], name: "promotion_version_program_fk" }),
  unique("promotion_id_program").on(t.id, t.programId), check("promotion_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("promotion_valid_range", sql`${t.endsAt} IS NULL OR ${t.startsAt} IS NULL OR ${t.endsAt} > ${t.startsAt}`),
  check("promotion_demo_title", sql`NOT ${t.isDemo} OR ${t.title} LIKE 'DEMO%'`),
  check("promotion_timezone", sql`${t.timeZone} = 'UTC' OR ${t.timeZone} ~ '^[A-Za-z_]+(/[A-Za-z0-9_+.-]+)+$'`),
  check("promotion_reward_nonnegative", sql`${t.rewardAmount} IS NULL OR ${t.rewardAmount} >= 0`), index("promotion_publication_start").on(t.publicationStatus, t.startsAt),
]);

export const promotionVersions = pgTable("promotion_versions", {
  id: id(), promotionId: uuid("promotion_id").notNull().references(() => promotions.id), version: integer("version").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(), revisionReason: text("revision_reason").notNull(), actor: text("actor").notNull(), createdAt: createdAt(),
}, (t) => [unique("promotion_version_number").on(t.promotionId, t.version), check("promotion_version_positive", sql`${t.version} > 0`)]);

export const promotionRules = pgTable("promotion_rules", {
  promotionId: uuid("promotion_id").notNull().references(() => promotions.id), ruleVersionId: uuid("rule_version_id").notNull().references(() => ruleVersions.id), createdAt: createdAt(),
}, (t) => [unique("promotion_rule_unique").on(t.promotionId, t.ruleVersionId)]);

export const evidence = pgTable("evidence", {
  id: id(), ruleVersionId: uuid("rule_version_id").references(() => ruleVersions.id), sourceLabel: text("source_label").notNull(),
  sourceUrl: text("source_url"), sourceKind: sourceKind("source_kind").notNull().default("other"), originalPublishedAt: instant("original_published_at"),
  capturedAt: instant("captured_at").notNull(), verifiedAt: instant("verified_at"),
  verificationStatus: verificationStatus("verification_status").notNull().default("unverified"), excerpt: text("excerpt").notNull(),
  scope: text("scope"), isDemo: boolean("is_demo").notNull().default(false), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [
  unique("evidence_source_url").on(t.sourceUrl), check("evidence_url_scheme", sql`${t.sourceUrl} IS NULL OR ${t.sourceUrl} ~ '^https?://'`),
  check("evidence_real_source", sql`${t.isDemo} OR ${t.sourceUrl} IS NOT NULL`), check("evidence_verified_time", sql`${t.verifiedAt} IS NULL OR ${t.verifiedAt} >= ${t.capturedAt}`),
  index("evidence_version").on(t.ruleVersionId),
]);

export const promotionEvidence = pgTable("promotion_evidence", {
  promotionId: uuid("promotion_id").notNull().references(() => promotions.id), evidenceId: uuid("evidence_id").notNull().references(() => evidence.id), createdAt: createdAt(),
}, (t) => [unique("promotion_evidence_unique").on(t.promotionId, t.evidenceId)]);

export const guideCategories = pgTable("guide_categories", {
  id: id(), slug: text("slug").notNull().unique(), name: text("name").notNull(), position: integer("position").notNull(), createdAt: createdAt(),
}, (t) => [check("guide_category_position", sql`${t.position} > 0`)]);

export const guides = pgTable("guides", {
  id: id(), programId: uuid("program_id").notNull().references(() => programs.id), categoryId: uuid("category_id").notNull().references(() => guideCategories.id),
  slug: text("slug").notNull().unique(), title: text("title").notNull(), summary: text("summary").notNull(), body: text("body").notNull(),
  tags: jsonb("tags").$type<string[]>().notNull().default([]), publicationStatus: publicationStatus("publication_status").notNull().default("draft"),
  verificationStatus: verificationStatus("verification_status").notNull().default("unverified"), isDemo: boolean("is_demo").notNull().default(false),
  publishedAt: instant("published_at"), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [check("guide_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`), check("guide_demo_title", sql`NOT ${t.isDemo} OR ${t.title} LIKE 'DEMO%'`)]);

export const guideVersions = pgTable("guide_versions", {
  id: id(), guideId: uuid("guide_id").notNull().references(() => guides.id), version: integer("version").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(), revisionReason: text("revision_reason").notNull(), actor: text("actor").notNull(), createdAt: createdAt(),
}, (t) => [unique("guide_version_number").on(t.guideId, t.version), check("guide_version_positive", sql`${t.version} > 0`)]);

export const guideRuleVersions = pgTable("guide_rule_versions", {
  guideId: uuid("guide_id").notNull().references(() => guides.id), ruleVersionId: uuid("rule_version_id").notNull().references(() => ruleVersions.id), createdAt: createdAt(),
}, (t) => [unique("guide_rule_unique").on(t.guideId, t.ruleVersionId)]);

export const guidePromotions = pgTable("guide_promotions", {
  guideId: uuid("guide_id").notNull().references(() => guides.id), promotionId: uuid("promotion_id").notNull().references(() => promotions.id), createdAt: createdAt(),
}, (t) => [unique("guide_promotion_unique").on(t.guideId, t.promotionId)]);

export const guideEvidence = pgTable("guide_evidence", {
  guideId: uuid("guide_id").notNull().references(() => guides.id), evidenceId: uuid("evidence_id").notNull().references(() => evidence.id), createdAt: createdAt(),
}, (t) => [unique("guide_evidence_unique").on(t.guideId, t.evidenceId)]);

// Owner IDs reserve tenant scope; this table is not an authentication system.
export const owners = pgTable("owners", { id: id(), createdAt: createdAt() });

export const wallets = pgTable("wallets", {
  id: id(), ownerId: uuid("owner_id").notNull().references(() => owners.id), programId: uuid("program_id").notNull().references(() => programs.id),
  membershipTier: text("membership_tier"), createdAt: createdAt(),
}, (t) => [unique("wallet_owner_program").on(t.ownerId, t.programId), unique("wallet_id_owner").on(t.id, t.ownerId), unique("wallet_id_program").on(t.id, t.programId)]);

export const pointBatches = pgTable("point_batches", {
  id: id(), walletId: uuid("wallet_id").notNull(), ownerId: uuid("owner_id").notNull(), source: text("source").notNull(),
  earnedPoints: bigint("earned_points", { mode: "bigint" }).notNull(), remainingPoints: bigint("remaining_points", { mode: "bigint" }).notNull(),
  earnedAt: instant("earned_at").notNull(), expiresAt: instant("expires_at"), createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.walletId, t.ownerId], foreignColumns: [wallets.id, wallets.ownerId], name: "batch_wallet_owner_fk" }),
  check("point_amounts_valid", sql`${t.earnedPoints} >= 0 AND ${t.remainingPoints} >= 0 AND ${t.remainingPoints} <= ${t.earnedPoints}`),
  check("point_expiry_valid", sql`${t.expiresAt} IS NULL OR ${t.expiresAt} > ${t.earnedAt}`), index("batch_owner_expiry").on(t.ownerId, t.expiresAt),
]);

export const actions = pgTable("actions", {
  id: id(), ownerId: uuid("owner_id").notNull().references(() => owners.id), promotionId: uuid("promotion_id").notNull(), walletId: uuid("wallet_id").notNull(),
  programId: uuid("program_id").notNull(), status: actionStatus("status").notNull().default("saved"), claimDeadline: instant("claim_deadline"),
  realizedSavingMinor: bigint("realized_saving_minor", { mode: "bigint" }), currency: text("currency").notNull().default("CNY"), createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.promotionId, t.programId], foreignColumns: [promotions.id, promotions.programId], name: "action_promotion_program_fk" }),
  foreignKey({ columns: [t.walletId, t.ownerId], foreignColumns: [wallets.id, wallets.ownerId], name: "action_wallet_owner_fk" }),
  foreignKey({ columns: [t.walletId, t.programId], foreignColumns: [wallets.id, wallets.programId], name: "action_wallet_program_fk" }),
  check("action_currency", sql`${t.currency} = 'CNY'`), check("realized_saving_valid", sql`${t.realizedSavingMinor} IS NULL OR (${t.status} = 'completed' AND ${t.realizedSavingMinor} >= 0)`),
  index("action_owner_deadline").on(t.ownerId, t.claimDeadline),
]);

export const auditLogs = pgTable("audit_logs", {
  id: id(), actorOwnerId: uuid("actor_owner_id").references(() => owners.id), actor: text("actor"), operation: text("operation").notNull(),
  entityType: text("entity_type").notNull(), entityId: uuid("entity_id").notNull(), occurredAt: createdAt(), changedFields: jsonb("changed_fields").$type<string[]>().notNull(),
}, (t) => [check("audit_fields_array", sql`jsonb_typeof(${t.changedFields}) = 'array'`)]);
