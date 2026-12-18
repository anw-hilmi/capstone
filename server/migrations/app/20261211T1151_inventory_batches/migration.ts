#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/ad91c7656de57d13653777a42254792f097ef44c0915c1201944028b6e5296df/contract';
import startContract from '../../snapshots/ad91c7656de57d13653777a42254792f097ef44c0915c1201944028b6e5296df/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f48dc9ad4546ebd0cb4af355343de01275e1d6db5b2ff4445abb3b77f52e659e/contract';
import endContract from '../../snapshots/f48dc9ad4546ebd0cb4af355343de01275e1d6db5b2ff4445abb3b77f52e659e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

// Fence aggregate-only application writers before applying; reconcile post-migration writes before trusting batch balances.
export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'InventoryBatch',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inventoryItemId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('quantityReceived', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('quantityRemaining', 'numeric', {
            notNull: true,
            codecRef: { codecId: 'pg/numeric@1' },
          }),
          col('receivedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'StockMovement',
        column: col('inventoryBatchId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryBatch',
        index: 'InventoryBatch_inventoryItemId_expiresAt_idx_06213d1b',
        columns: ['inventoryItemId', 'expiresAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'InventoryBatch',
        index: 'InventoryBatch_inventoryItemId_idx_ddbb7ccf',
        columns: ['inventoryItemId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'StockMovement',
        index: 'StockMovement_inventoryBatchId_idx_63a1298f',
        columns: ['inventoryBatchId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'InventoryBatch',
        foreignKey: {
          name: 'InventoryBatch_inventoryItemId_fkey',
          columns: ['inventoryItemId'],
          references: { schema: 'public', table: 'InventoryItem', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'StockMovement',
        foreignKey: {
          name: 'StockMovement_inventoryBatchId_fkey',
          columns: ['inventoryBatchId'],
          references: { schema: 'public', table: 'InventoryBatch', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
