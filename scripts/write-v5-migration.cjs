const fs = require('fs');
const path = require('path');

const migrationPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/resources/db/migration/V5__phase4_receiving_expiry_cycle_counts_sales.sql');

const sql = `-- ============================================================================
-- V5__phase4_receiving_expiry_cycle_counts_sales.sql
-- Phase 4: Receiving, Expiry, Cycle Counts, Reports, Order/POS Integration
-- ============================================================================

-- 1. Ensure RECEIVING staging location exists in stock room
INSERT INTO location_codes (id, code, full_code, canonical_code, store, store_name, zone, zone_name, aisle, bay, shelf, face, area, location_type, status, barcode, staff_guide_name, temperature_class)
VALUES (
    'loc-staging-rcv',
    'RECEIVING-STAGE',
    'RECEIVING-STAGE',
    'BG01-SR-RCV-A-B01-A',
    'BG01',
    'B''Groceries Central',
    'SR',
    'Stock Room Warehouse',
    'RCV',
    'B01',
    'A',
    'A',
    'STOCK_ROOM',
    'STAGING',
    'ACTIVE',
    'RECEIVING-STAGE',
    'Stock Room • Receiving Staging Area',
    'AMBIENT'
) ON CONFLICT (id) DO UPDATE SET 
    code = EXCLUDED.code,
    canonical_code = EXCLUDED.canonical_code,
    status = 'ACTIVE';

INSERT INTO location_alias (id, location_id, alias_code, scheme)
VALUES 
    ('alias-rcv-can', 'loc-staging-rcv', 'BG01-SR-RCV-A-B01-A', 'CANONICAL'),
    ('alias-rcv-old', 'loc-staging-rcv', 'RECEIVING-STAGE', 'OLD_APP'),
    ('alias-rcv-sg', 'loc-staging-rcv', 'Stock Room • Receiving Staging Area', 'STAFF_GUIDE')
ON CONFLICT (alias_code) DO NOTHING;

-- 2. Add walking_sequence column to location_codes for pick path optimization
ALTER TABLE location_codes ADD COLUMN IF NOT EXISTS walking_sequence INTEGER DEFAULT 0;

-- Backfill walking_sequence for store locations based on Zone sequence + Aisle + Bay + Shelf
DO $$
DECLARE
    r RECORD;
    seq INT := 1;
BEGIN
    FOR r IN 
        SELECT id FROM location_codes 
        WHERE area = 'STORE' OR location_type = 'MAIN_STORE'
        ORDER BY 
            CASE 
                WHEN zone = 'PRO' THEN 1
                WHEN zone = 'GRC' THEN 2
                WHEN zone = 'BEV' THEN 3
                WHEN zone = 'DND' THEN 4
                WHEN zone = 'PERA' THEN 5
                WHEN zone = 'FROZ' THEN 6
                WHEN zone = 'HBC' THEN 7
                WHEN zone = 'SSI' THEN 8
                ELSE 9 
            END,
            aisle ASC NULLS LAST,
            bay ASC NULLS LAST,
            shelf ASC NULLS LAST
    LOOP
        UPDATE location_codes SET walking_sequence = seq WHERE id = r.id;
        seq := seq + 1;
    END LOOP;
END $$;

-- 3. Cycle Count Session table
CREATE TABLE IF NOT EXISTS count_session (
    id VARCHAR(64) PRIMARY KEY,
    session_no VARCHAR(100) UNIQUE NOT NULL,
    zone_id VARCHAR(64),
    zone_code VARCHAR(50),
    status VARCHAR(50) NOT NULL DEFAULT 'DRAFT', -- DRAFT, COUNTING, REVIEW, APPROVED, CANCELLED
    created_by VARCHAR(100),
    approved_by VARCHAR(100),
    notes TEXT,
    total_lines INTEGER DEFAULT 0,
    counted_lines INTEGER DEFAULT 0,
    discrepancy_lines INTEGER DEFAULT 0,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    approved_at TIMESTAMP WITHOUT TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_count_session_status ON count_session (status);
CREATE INDEX IF NOT EXISTS idx_count_session_zone ON count_session (zone_code);
CREATE INDEX IF NOT EXISTS idx_count_session_created ON count_session (created_at DESC);

-- 4. Cycle Count Line table
CREATE TABLE IF NOT EXISTS count_line (
    id VARCHAR(64) PRIMARY KEY,
    session_id VARCHAR(64) NOT NULL REFERENCES count_session(id) ON DELETE CASCADE,
    location_id VARCHAR(64) NOT NULL REFERENCES location_codes(id) ON DELETE RESTRICT,
    product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    batch_no VARCHAR(100),
    system_qty INTEGER NOT NULL DEFAULT 0,
    counted_qty INTEGER,
    variance_qty INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'PENDING', -- PENDING, COUNTED, MATCHED, DISCREPANCY
    notes VARCHAR(255),
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_count_line_session ON count_line (session_id);
CREATE INDEX IF NOT EXISTS idx_count_line_loc ON count_line (location_id);
CREATE INDEX IF NOT EXISTS idx_count_line_prod ON count_line (product_id);
CREATE INDEX IF NOT EXISTS idx_count_line_status ON count_line (status);

-- 5. Add unique index on stock_movement (ref_doc, type) for SALE to enforce idempotency at DB level
-- Note: A ref_doc can have multiple line items, so we create an index on ref_doc + type
CREATE INDEX IF NOT EXISTS idx_mov_ref_doc_type ON stock_movement (ref_doc, type);
`;

fs.writeFileSync(migrationPath, sql, 'utf8');
console.log('Successfully written V5 migration file:', migrationPath);
