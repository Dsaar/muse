#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/42734997357e5e1333b80eb678df3ae2c005006e675ab66e31bf3cd5f3df972d/contract';
import endContract from '../../snapshots/42734997357e5e1333b80eb678df3ae2c005006e675ab66e31bf3cd5f3df972d/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f05488342e2127fa3a24781697c294e6e7ff99447861ac9c5f20c0ba3e741a2e/contract';
import startContract from '../../snapshots/f05488342e2127fa3a24781697c294e6e7ff99447861ac9c5f20c0ba3e741a2e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

/*
 * Plan 09 (teams), filled by hand where the planner left slots:
 *   - one personal Workspace per existing User, before any key points at Workspace;
 *   - every workspaceId backfilled from userId, so every existing row is its owner's Personal;
 *   - Usage.userId dropped only after Usage.workspaceId has copied it (the planner dropped it first);
 *   - the author keys Chat.userId, Generation.userId and CreditEntry.userId re-made as NO ACTION
 *     (the planner didn't see their change from CASCADE), so deleting a User never deletes a team's rows.
 * Raw SQL through the builder over the end contract; building opens no connection.
 */
const { raw } = postgres({ contract: contractFromJson<End>(endContract) });

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({ schema: 'public', table: 'Chat', constraint: 'Chat_userId_fkey', kind: 'foreignKey' }),
      this.dropConstraint({ schema: 'public', table: 'Generation', constraint: 'Generation_userId_fkey', kind: 'foreignKey' }),
      this.dropConstraint({ schema: 'public', table: 'CreditEntry', constraint: 'CreditEntry_userId_fkey', kind: 'foreignKey' }),
      this.dropConstraint({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_chatId_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_messageId_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_chatId_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_userId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({ schema: 'public', table: 'Chat', constraint: 'Chat_id_userId_key' }),
      this.dropConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_id_userId_key',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_pkey',
        kind: 'primaryKey',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_chatId_userId_idx_78a5fc80',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_userId_lastActivityAt_idx_714e69bd',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_userId_periodStart_idx_6ead9c6a',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_messageId_userId_idx_afa62db1',
      }),
      this.dropIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_userId_idx_78a5fc80',
      }),
      this.dropIndex({ schema: 'public', table: 'Usage', index: 'Usage_userId_idx_a489d58a' }),
      this.createTable({
        schema: 'public',
        table: 'Workspace',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Workspace_kind_check_20ec3460', sql`"kind" IN ('personal', 'team')`),
          checkExpression(
            'workspace_id_matches_kind_8b2a507e',
            sql`(kind = 'personal' AND starts_with(id, 'user_')) OR (kind = 'team' AND starts_with(id, 'org_'))`,
          ),
        ],
      }),
      this.dataTransform(this.endContract, 'personal-workspace-per-user', {
        check: () => raw.sql`SELECT 'x'::text AS found FROM "User" u WHERE NOT EXISTS (SELECT 1 FROM "Workspace" w WHERE w.id = u.id) LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`INSERT INTO "Workspace" (id, kind) SELECT id, 'personal' FROM "User" ON CONFLICT (id) DO NOTHING`.affectedCount().build(),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Asset',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Asset-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'Asset', column: 'workspaceId' },
        check: () => raw.sql`SELECT 'x'::text AS found FROM "Asset" WHERE "workspaceId" IS NULL LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`UPDATE "Asset" SET "workspaceId" = "userId" WHERE "workspaceId" IS NULL`.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'Asset', column: 'workspaceId' }),
      this.addColumn({
        schema: 'public',
        table: 'Chat',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Chat-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'Chat', column: 'workspaceId' },
        check: () => raw.sql`SELECT 'x'::text AS found FROM "Chat" WHERE "workspaceId" IS NULL LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`UPDATE "Chat" SET "workspaceId" = "userId" WHERE "workspaceId" IS NULL`.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'Chat', column: 'workspaceId' }),
      this.addColumn({
        schema: 'public',
        table: 'CreditEntry',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-CreditEntry-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'CreditEntry', column: 'workspaceId' },
        check: () => raw.sql`SELECT 'x'::text AS found FROM "CreditEntry" WHERE "workspaceId" IS NULL LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`UPDATE "CreditEntry" SET "workspaceId" = "userId" WHERE "workspaceId" IS NULL`.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'CreditEntry', column: 'workspaceId' }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Generation-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'Generation', column: 'workspaceId' },
        check: () => raw.sql`SELECT 'x'::text AS found FROM "Generation" WHERE "workspaceId" IS NULL LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`UPDATE "Generation" SET "workspaceId" = "userId" WHERE "workspaceId" IS NULL`.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'Generation', column: 'workspaceId' }),
      this.addColumn({
        schema: 'public',
        table: 'Message',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Message-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'Message', column: 'workspaceId' },
        check: () => raw.sql`SELECT 'x'::text AS found FROM "Message" WHERE "workspaceId" IS NULL LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`UPDATE "Message" SET "workspaceId" = "userId" WHERE "workspaceId" IS NULL`.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'Message', column: 'workspaceId' }),
      this.addColumn({
        schema: 'public',
        table: 'Usage',
        column: col('workspaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dataTransform(this.endContract, 'backfill-Usage-workspaceId', {
        backfillsColumn: { schema: 'public', table: 'Usage', column: 'workspaceId' },
        check: () => raw.sql`SELECT 'x'::text AS found FROM "Usage" WHERE "workspaceId" IS NULL LIMIT 1`.returnsRow({ found: 'pg/text@1' }).build(),
        run: () => raw.sql`UPDATE "Usage" SET "workspaceId" = "userId" WHERE "workspaceId" IS NULL`.affectedCount().build(),
      }),
      this.setNotNull({ schema: 'public', table: 'Usage', column: 'workspaceId' }),
      this.dropColumn({ schema: 'public', table: 'Usage', column: 'userId' }),
      this.dropNotNull({ schema: 'public', table: 'CreditEntry', column: 'userId' }),
      this.addPrimaryKey({
        schema: 'public',
        table: 'Usage',
        constraint: 'Usage_pkey',
        columns: ['workspaceId', 'periodStart'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Chat',
        constraint: 'Chat_id_workspaceId_key',
        columns: ['id', 'workspaceId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_id_workspaceId_key',
        columns: ['id', 'workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_chatId_workspaceId_idx_d425fe44',
        columns: ['chatId', 'workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_workspaceId_lastActivityAt_idx_5af76aad',
        columns: ['workspaceId', { name: 'lastActivityAt', direction: 'desc' }],
        extras: { where: sql`"deletedAt" IS NULL` },
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_workspaceId_periodStart_idx_c51a0fd8',
        columns: ['workspaceId', 'periodStart'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_messageId_workspaceId_idx_d630543c',
        columns: ['messageId', 'workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_workspaceId_idx_d425fe44',
        columns: ['chatId', 'workspaceId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Usage',
        index: 'Usage_workspaceId_idx_ba65f874',
        columns: ['workspaceId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_chatId_workspaceId_fkey',
          columns: ['chatId', 'workspaceId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'workspaceId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_messageId_workspaceId_fkey',
          columns: ['messageId', 'workspaceId'],
          references: { schema: 'public', table: 'Message', columns: ['id', 'workspaceId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_chatId_workspaceId_fkey',
          columns: ['chatId', 'workspaceId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'workspaceId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'public', table: 'Workspace', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CreditEntry',
        foreignKey: {
          name: 'CreditEntry_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'public', table: 'Workspace', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Usage',
        foreignKey: {
          name: 'Usage_workspaceId_fkey',
          columns: ['workspaceId'],
          references: { schema: 'public', table: 'Workspace', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      ...(['Chat', 'Generation', 'CreditEntry'] as const).map((table) =>
        this.addForeignKey({
          schema: 'public',
          table,
          foreignKey: {
            name: `${table}_userId_fkey`,
            columns: ['userId'],
            references: { schema: 'public', table: 'User', columns: ['id'] },
          },
        }),
      ),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
