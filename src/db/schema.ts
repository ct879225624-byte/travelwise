import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => instant("created_at").notNull().defaultNow();

export const programKind = pgEnum("program_kind", ["hotel", "airline", "bank"]);
export const publicationStatus = pgEnum("publication_status", ["draft", "published", "archived"]);
export const qualification = pgEnum("qualification", ["unknown", "verified", "ineligible"]);
export const stacking = pgEnum("stacking", ["unknown", "allowed", "disallowed"]);
export const actionStatus = pgEnum("action_status", ["saved", "participating", "awaiting_reward", "completed", "cancelled"]);

export const programs = pgTable("programs", {
  id: id(), code: text("code").notNull().unique(), name: text("name").notNull(),
  kind: programKind("kind").notNull(), pointsName: text("points_name").notNull(), createdAt: createdAt(),
}, (t) => [check("program_code_format", sql`${t.code} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)]);

export const rules = pgTable("rules", {
  id: id(), programId: uuid("program_id").notNull().references(() => programs.id),
  code: text("code").notNull(), name: text("name").notNull(), createdAt: createdAt(),
}, (t) => [unique("rule_program_code").on(t.programId, t.code), unique("rule_id_program").on(t.id, t.programId)]);

export const ruleVersions = pgTable("rule_versions", {
  id: id(), ruleId: uuid("rule_id").notNull(), programId: uuid("program_id").notNull(),
  version: integer("version").notNull(), terms: jsonb("terms").$type<string[]>().notNull(),
  validFrom: instant("valid_from").notNull(), validUntil: instant("valid_until"),
  timeZone: text("time_zone").notNull(), isDemo: boolean("is_demo").notNull().default(false), createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.ruleId, t.programId], foreignColumns: [rules.id, rules.programId], name: "version_rule_program_fk" }),
  unique("rule_version_number").on(t.ruleId, t.version), unique("version_id_program").on(t.id, t.programId),
  check("version_positive", sql`${t.version} > 0`),
  check("version_valid_range", sql`${t.validUntil} IS NULL OR ${t.validUntil} > ${t.validFrom}`),
  check("version_terms_array", sql`jsonb_typeof(${t.terms}) = 'array'`),
  check("version_timezone", sql`${t.timeZone} = 'UTC' OR ${t.timeZone} ~ '^[A-Za-z_]+(/[A-Za-z0-9_+.-]+)+$'`),
]);

export const promotions = pgTable("promotions", {
  id: id(), programId: uuid("program_id").notNull().references(() => programs.id),
  ruleVersionId: uuid("rule_version_id").notNull(), slug: text("slug").notNull().unique(),
  title: text("title").notNull(), summary: text("summary").notNull(), category: text("category").notNull(),
  publicationStatus: publicationStatus("publication_status").notNull().default("draft"),
  isSuspended: boolean("is_suspended").notNull().default(false), isDemo: boolean("is_demo").notNull().default(false),
  startsAt: instant("starts_at").notNull(), endsAt: instant("ends_at").notNull(), timeZone: text("time_zone").notNull(),
  qualification: qualification("qualification").notNull().default("unknown"),
  stacking: stacking("stacking").notNull().default("unknown"), createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.ruleVersionId, t.programId], foreignColumns: [ruleVersions.id, ruleVersions.programId], name: "promotion_version_program_fk" }),
  unique("promotion_id_program").on(t.id, t.programId),
  check("promotion_slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("promotion_valid_range", sql`${t.endsAt} > ${t.startsAt}`),
  check("promotion_demo_title", sql`NOT ${t.isDemo} OR ${t.title} LIKE 'DEMO%'`),
  check("promotion_timezone", sql`${t.timeZone} = 'UTC' OR ${t.timeZone} ~ '^[A-Za-z_]+(/[A-Za-z0-9_+.-]+)+$'`),
  index("promotion_publication_start").on(t.publicationStatus, t.startsAt),
]);

export const evidence = pgTable("evidence", {
  id: id(), ruleVersionId: uuid("rule_version_id").notNull().references(() => ruleVersions.id),
  sourceLabel: text("source_label").notNull(), sourceUrl: text("source_url"), excerpt: text("excerpt").notNull(),
  isDemo: boolean("is_demo").notNull().default(false), capturedAt: instant("captured_at").notNull(),
  verifiedAt: instant("verified_at"), createdAt: createdAt(),
}, (t) => [
  check("evidence_url_scheme", sql`${t.sourceUrl} IS NULL OR ${t.sourceUrl} ~ '^https?://'`),
  check("evidence_real_source", sql`${t.isDemo} OR ${t.sourceUrl} IS NOT NULL`),
  check("evidence_verified_time", sql`${t.verifiedAt} IS NULL OR ${t.verifiedAt} >= ${t.capturedAt}`),
  index("evidence_version").on(t.ruleVersionId),
]);

// Owner IDs reserve tenant scope; this table is not an authentication system.
export const owners = pgTable("owners", { id: id(), createdAt: createdAt() });

export const wallets = pgTable("wallets", {
  id: id(), ownerId: uuid("owner_id").notNull().references(() => owners.id),
  programId: uuid("program_id").notNull().references(() => programs.id),
  membershipTier: text("membership_tier"), createdAt: createdAt(),
}, (t) => [
  unique("wallet_owner_program").on(t.ownerId, t.programId),
  unique("wallet_id_owner").on(t.id, t.ownerId), unique("wallet_id_program").on(t.id, t.programId),
]);

export const pointBatches = pgTable("point_batches", {
  id: id(), walletId: uuid("wallet_id").notNull(), ownerId: uuid("owner_id").notNull(), source: text("source").notNull(),
  earnedPoints: bigint("earned_points", { mode: "bigint" }).notNull(), remainingPoints: bigint("remaining_points", { mode: "bigint" }).notNull(),
  earnedAt: instant("earned_at").notNull(), expiresAt: instant("expires_at"), createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.walletId, t.ownerId], foreignColumns: [wallets.id, wallets.ownerId], name: "batch_wallet_owner_fk" }),
  check("point_amounts_valid", sql`${t.earnedPoints} >= 0 AND ${t.remainingPoints} >= 0 AND ${t.remainingPoints} <= ${t.earnedPoints}`),
  check("point_expiry_valid", sql`${t.expiresAt} IS NULL OR ${t.expiresAt} > ${t.earnedAt}`),
  index("batch_owner_expiry").on(t.ownerId, t.expiresAt),
]);

export const actions = pgTable("actions", {
  id: id(), ownerId: uuid("owner_id").notNull().references(() => owners.id),
  promotionId: uuid("promotion_id").notNull(), walletId: uuid("wallet_id").notNull(), programId: uuid("program_id").notNull(),
  status: actionStatus("status").notNull().default("saved"),
  // Personal claim deadline is separate from promotion.endsAt.
  claimDeadline: instant("claim_deadline"),
  realizedSavingMinor: bigint("realized_saving_minor", { mode: "bigint" }), currency: text("currency").notNull().default("CNY"),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ columns: [t.promotionId, t.programId], foreignColumns: [promotions.id, promotions.programId], name: "action_promotion_program_fk" }),
  foreignKey({ columns: [t.walletId, t.ownerId], foreignColumns: [wallets.id, wallets.ownerId], name: "action_wallet_owner_fk" }),
  foreignKey({ columns: [t.walletId, t.programId], foreignColumns: [wallets.id, wallets.programId], name: "action_wallet_program_fk" }),
  check("action_currency", sql`${t.currency} = 'CNY'`),
  check("realized_saving_valid", sql`${t.realizedSavingMinor} IS NULL OR (${t.status} = 'completed' AND ${t.realizedSavingMinor} >= 0)`),
  index("action_owner_deadline").on(t.ownerId, t.claimDeadline),
]);

export const auditLogs = pgTable("audit_logs", {
  id: id(), actorOwnerId: uuid("actor_owner_id").references(() => owners.id), operation: text("operation").notNull(),
  entityType: text("entity_type").notNull(), entityId: uuid("entity_id").notNull(), occurredAt: createdAt(),
  // Store safe field names, not secrets or raw member account details.
  changedFields: jsonb("changed_fields").$type<string[]>().notNull(),
}, (t) => [check("audit_fields_array", sql`jsonb_typeof(${t.changedFields}) = 'array'`)]);
