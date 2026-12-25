#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/d61ee693f343d3e69ac22115694a0f76b8cf254e70ddb4a849b74fcf5d509757/contract';
import startContract from '../../snapshots/d61ee693f343d3e69ac22115694a0f76b8cf254e70ddb4a849b74fcf5d509757/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f05488342e2127fa3a24781697c294e6e7ff99447861ac9c5f20c0ba3e741a2e/contract';
import endContract from '../../snapshots/f05488342e2127fa3a24781697c294e6e7ff99447861ac9c5f20c0ba3e741a2e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropCheckConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'message_prompt_by_kind_92519566',
      }),
      this.createTable({
        schema: 'public',
        table: 'ProductRead',
        columns: [
          col('category', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('colors', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('errorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finishedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('materials', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('product', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('publicId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('schemaVersion', 'int2', { notNull: true, codecRef: { codecId: 'pg/int2@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'ProductRead_category_check_3581b497',
            sql`"category" IN ('beauty', 'fragrance', 'apparel', 'footwear', 'jewelry_accessories', 'bags', 'electronics', 'home', 'kitchen', 'food', 'beverage', 'health', 'sports_outdoors', 'toys_baby', 'pet', 'tools_auto', 'stationery_books', 'other')`,
          ),
          checkExpression(
            'ProductRead_colors_elem_not_null_7d4593f4',
            sql`array_position("colors", NULL) IS NULL`,
          ),
          checkExpression(
            'ProductRead_materials_elem_not_null_9b94a87d',
            sql`array_position("materials", NULL) IS NULL`,
          ),
          checkExpression(
            'ProductRead_status_check_994c13ad',
            sql`"status" IN ('reading', 'ready', 'failed')`,
          ),
          checkExpression(
            'product_read_error_code_length_4637b2f0',
            sql`"errorCode" IS NULL OR char_length("errorCode") <= 40`,
          ),
          checkExpression(
            'product_read_error_only_failed_3703aa6e',
            sql`status = 'failed' OR "errorCode" IS NULL`,
          ),
          checkExpression(
            'product_read_finished_when_final_62f11951',
            sql`("finishedAt" IS NOT NULL) = (status IN ('ready', 'failed'))`,
          ),
          checkExpression(
            'product_read_list_sizes_2dd3b62f',
            sql`cardinality(colors) <= 4 AND cardinality(materials) <= 3`,
          ),
          checkExpression(
            'product_read_product_length_580622c4',
            sql`product IS NULL OR char_length(product) BETWEEN 2 AND 60`,
          ),
          checkExpression(
            'product_read_ready_has_facts_e89797bb',
            sql`status <> 'ready' OR (product IS NOT NULL AND category IS NOT NULL AND cardinality(colors) BETWEEN 1 AND 4)`,
          ),
        ],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('promptTemplate', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Generation',
        column: col('providerPrompt', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'generation_prompt_after_claim_c040041e',
        expression: sql`status <> 'queued' OR "providerPrompt" IS NULL`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'generation_prompt_length_47dab3a7',
        expression: sql`"providerPrompt" IS NULL OR char_length("providerPrompt") <= 4000`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Generation',
        constraint: 'generation_prompt_with_template_11a3b55c',
        expression: sql`("providerPrompt" IS NULL) = ("promptTemplate" IS NULL)`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'message_prompt_by_kind_b199ee05',
        expression: sql`(kind IN ('edit', 'remove') AND prompt IS NOT NULL) OR kind IN ('generate', 'background') OR (kind = 'fill169' AND prompt IS NULL)`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'Message',
        constraint: 'message_prompt_not_blank_fcdd41ce',
        expression: sql`prompt IS NULL OR char_length(btrim(prompt)) >= 1`,
      }),
      this.addUnique({
        schema: 'public',
        table: 'ProductRead',
        constraint: 'ProductRead_publicId_key',
        columns: ['publicId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ProductRead',
        index: 'ProductRead_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ProductRead',
        index: 'product_read_sweep_7ac371a9',
        columns: ['status', 'createdAt'],
        extras: { where: sql`status = 'reading'` },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ProductRead',
        foreignKey: {
          name: 'ProductRead_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
