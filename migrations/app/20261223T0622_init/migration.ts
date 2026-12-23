#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/d61ee693f343d3e69ac22115694a0f76b8cf254e70ddb4a849b74fcf5d509757/contract';
import endContract from '../../snapshots/d61ee693f343d3e69ac22115694a0f76b8cf254e70ddb4a849b74fcf5d509757/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Asset',
        columns: [
          col('bytes', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('cloudinaryAssetId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('format', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('generationId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('headline', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('height', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('originalFilename', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('parentId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('publicId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('version', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('width', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Asset_format_check_3fe16ede', sql`"format" IN ('jpg', 'png', 'webp')`),
          checkExpression('Asset_kind_check_bf75e2dc', sql`"kind" IN ('upload', 'generated')`),
          checkExpression('asset_dimensions_positive_fe14e3b9', sql`width > 0 AND height > 0`),
          checkExpression(
            'asset_generation_iff_generated_8f945b64',
            sql`(kind = 'generated') = ("generationId" IS NOT NULL)`,
          ),
          checkExpression(
            'asset_headline_length_9084b5ae',
            sql`headline IS NULL OR char_length(headline) BETWEEN 1 AND 80`,
          ),
          checkExpression(
            'asset_original_filename_f25e9567',
            sql`"originalFilename" IS NULL OR (kind = 'upload' AND char_length("originalFilename") <= 255)`,
          ),
          checkExpression(
            'asset_parent_iff_result_f407f4fa',
            sql`(kind = 'upload') = ("parentId" IS NULL)`,
          ),
          checkExpression(
            'asset_upload_max_bytes_66fed72d',
            sql`kind <> 'upload' OR bytes <= 10485760`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Chat',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('lastActivityAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('selectedAssetId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('chat_title_length_df42cc50', sql`char_length(title) BETWEEN 1 AND 60`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'CreditEntry',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('delta', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('generationId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('note', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'CreditEntry_reason_check_245c46ba',
            sql`"reason" IN ('charge', 'refund', 'grant', 'adjustment')`,
          ),
          checkExpression(
            'credit_entry_note_length_3c3cef86',
            sql`note IS NULL OR char_length(note) <= 200`,
          ),
          checkExpression(
            'credit_entry_reason_rules_eb4f086b',
            sql`(reason = 'charge' AND delta > 0) OR (reason = 'refund' AND delta < 0) OR (reason = 'grant' AND delta > 0 AND note IS NOT NULL) OR (reason = 'adjustment' AND delta <> 0 AND note IS NOT NULL)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Generation',
        columns: [
          col('cost', 'int2', { notNull: true, codecRef: { codecId: 'pg/int2@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('errorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('errorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finishedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('messageId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('providerTaskId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('retryOfId', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('slot', 'int2', { notNull: true, codecRef: { codecId: 'pg/int2@1' } }),
          col('startedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Generation_status_check_d0e38641',
            sql`"status" IN ('queued', 'running', 'succeeded', 'failed')`,
          ),
          checkExpression('generation_cost_nonnegative_f036e88d', sql`cost >= 0`),
          checkExpression(
            'generation_error_message_length_41039835',
            sql`"errorMessage" IS NULL OR char_length("errorMessage") <= 500`,
          ),
          checkExpression(
            'generation_error_only_failed_19d2c6fa',
            sql`status = 'failed' OR ("errorCode" IS NULL AND "errorMessage" IS NULL)`,
          ),
          checkExpression(
            'generation_finished_when_final_48ac90d5',
            sql`("finishedAt" IS NOT NULL) = (status IN ('succeeded', 'failed'))`,
          ),
          checkExpression(
            'generation_queued_not_started_e14ab5d5',
            sql`status <> 'queued' OR "startedAt" IS NULL`,
          ),
          checkExpression('generation_slot_range_08eafdaa', sql`slot BETWEEN 1 AND 4`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Message',
        columns: [
          col('chatId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('idempotencyKey', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('prompt', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('sourceAssetId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('variationCount', 'int2', { notNull: true, codecRef: { codecId: 'pg/int2@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Message_kind_check_b4818b71',
            sql`"kind" IN ('generate', 'edit', 'background', 'remove', 'fill169')`,
          ),
          checkExpression(
            'message_prompt_by_kind_92519566',
            sql`(kind IN ('generate', 'edit', 'remove') AND prompt IS NOT NULL) OR kind = 'background' OR (kind = 'fill169' AND prompt IS NULL)`,
          ),
          checkExpression(
            'message_prompt_length_8562ffa6',
            sql`prompt IS NULL OR char_length(prompt) <= 500`,
          ),
          checkExpression(
            'message_variation_count_2b4ce00c',
            sql`"variationCount" BETWEEN 1 AND 4 AND (kind = 'generate' OR "variationCount" = 1)`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Usage',
        columns: [
          col('granted', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('periodStart', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('used', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['userId', 'periodStart']),
          checkExpression('usage_nonnegative_44b218a9', sql`used >= 0 AND granted >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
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
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_chatId_id_key',
        columns: ['chatId', 'id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_cloudinaryAssetId_key',
        columns: ['cloudinaryAssetId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_generationId_key',
        columns: ['generationId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Asset',
        constraint: 'Asset_publicId_key',
        columns: ['publicId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Chat',
        constraint: 'Chat_id_userId_key',
        columns: ['id', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_idempotencyKey_key',
        columns: ['idempotencyKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Generation',
        constraint: 'Generation_retryOfId_key',
        columns: ['retryOfId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_id_userId_key',
        columns: ['id', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Message',
        constraint: 'Message_userId_idempotencyKey_key',
        columns: ['userId', 'idempotencyKey'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_chatId_parentId_idx_6b3082c2',
        columns: ['chatId', 'parentId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'Asset_chatId_userId_idx_78a5fc80',
        columns: ['chatId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Asset',
        index: 'asset_one_upload_per_chat_97125dbd',
        columns: ['chatId'],
        extras: { where: sql`kind = 'upload'`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_id_selectedAssetId_idx_dd1b1d09',
        columns: ['id', 'selectedAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Chat',
        index: 'Chat_userId_lastActivityAt_idx_714e69bd',
        columns: ['userId', { name: 'lastActivityAt', direction: 'desc' }],
        extras: { where: sql`"deletedAt" IS NULL` },
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_generationId_idx_bba1b6e1',
        columns: ['generationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'CreditEntry_userId_periodStart_idx_6ead9c6a',
        columns: ['userId', 'periodStart'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditEntry',
        index: 'credit_entry_once_per_job_bb4a8f99',
        columns: ['generationId', 'reason'],
        extras: { where: sql`"generationId" IS NOT NULL`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_messageId_userId_idx_afa62db1',
        columns: ['messageId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'Generation_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Generation',
        index: 'generation_sweep_a1faaead',
        columns: ['status', 'startedAt'],
        extras: { where: sql`status IN ('queued', 'running')` },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_createdAt_idx_71a5d35d',
        columns: ['chatId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_sourceAssetId_idx_8f780e27',
        columns: ['chatId', 'sourceAssetId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_chatId_userId_idx_78a5fc80',
        columns: ['chatId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'message_fill169_once_cd6ef4c4',
        columns: ['sourceAssetId'],
        extras: { where: sql`kind = 'fill169'`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Usage',
        index: 'Usage_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_chatId_parentId_fkey',
          columns: ['chatId', 'parentId'],
          references: { schema: 'public', table: 'Asset', columns: ['chatId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_chatId_userId_fkey',
          columns: ['chatId', 'userId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Asset',
        foreignKey: {
          name: 'Asset_generationId_fkey',
          columns: ['generationId'],
          references: { schema: 'public', table: 'Generation', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_id_selectedAssetId_fkey',
          columns: ['id', 'selectedAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['chatId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Chat',
        foreignKey: {
          name: 'Chat_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CreditEntry',
        foreignKey: {
          name: 'CreditEntry_generationId_fkey',
          columns: ['generationId'],
          references: { schema: 'public', table: 'Generation', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'CreditEntry',
        foreignKey: {
          name: 'CreditEntry_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_messageId_userId_fkey',
          columns: ['messageId', 'userId'],
          references: { schema: 'public', table: 'Message', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Generation',
        foreignKey: {
          name: 'Generation_retryOfId_fkey',
          columns: ['retryOfId'],
          references: { schema: 'public', table: 'Generation', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_chatId_sourceAssetId_fkey',
          columns: ['chatId', 'sourceAssetId'],
          references: { schema: 'public', table: 'Asset', columns: ['chatId', 'id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Message',
        foreignKey: {
          name: 'Message_chatId_userId_fkey',
          columns: ['chatId', 'userId'],
          references: { schema: 'public', table: 'Chat', columns: ['id', 'userId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Usage',
        foreignKey: {
          name: 'Usage_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
