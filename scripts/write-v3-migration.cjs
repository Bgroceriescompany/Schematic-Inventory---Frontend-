const fs = require('fs');
const path = require('path');

const targetPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/resources/db/migration/V3__planogram_assignment_and_replenish_tasks.sql');

const sql = `-- V3__planogram_assignment_and_replenish_tasks.sql
-- Phase 2: Planogram assignment and automatic refill suggestions & replenishment task flow

-- 1. Create planogram_assignment table
CREATE TABLE IF NOT EXISTS planogram_assignment (
    id VARCHAR(100) PRIMARY KEY,
    location_id VARCHAR(100) NOT NULL REFERENCES location_codes(id) ON DELETE CASCADE,
    product_id VARCHAR(100) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    facings INTEGER NOT NULL DEFAULT 1,
    min_qty INTEGER NOT NULL DEFAULT 5,
    max_qty INTEGER NOT NULL DEFAULT 20,
    is_primary BOOLEAN NOT NULL DEFAULT true,
    valid_from TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    valid_to TIMESTAMP WITHOUT TIME ZONE,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_pga_facings CHECK (facings >= 1),
    CONSTRAINT chk_pga_min_qty CHECK (min_qty >= 0),
    CONSTRAINT chk_pga_max_qty CHECK (max_qty >= min_qty),
    CONSTRAINT chk_pga_valid_dates CHECK (valid_to IS NULL OR valid_from <= valid_to)
);

CREATE INDEX IF NOT EXISTS idx_pga_loc_prod ON planogram_assignment (location_id, product_id);
CREATE INDEX IF NOT EXISTS idx_pga_prod ON planogram_assignment (product_id);
CREATE INDEX IF NOT EXISTS idx_pga_loc ON planogram_assignment (location_id);
CREATE INDEX IF NOT EXISTS idx_pga_validity ON planogram_assignment (valid_from, valid_to);

-- Function and trigger to block overlapping validity for the same product and location
CREATE OR REPLACE FUNCTION check_planogram_overlap()
RETURNS TRIGGER AS $$
DECLARE
    overlap_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO overlap_count
    FROM planogram_assignment
    WHERE location_id = NEW.location_id
      AND product_id = NEW.product_id
      AND id <> COALESCE(NEW.id, '')
      AND (NEW.valid_to IS NULL OR valid_from < NEW.valid_to)
      AND (valid_to IS NULL OR NEW.valid_from < valid_to);

    IF overlap_count > 0 THEN
        RAISE EXCEPTION 'Overlapping planogram assignment exists for product % at location %', NEW.product_id, NEW.location_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_planogram_overlap ON planogram_assignment;
CREATE TRIGGER trg_check_planogram_overlap
BEFORE INSERT OR UPDATE ON planogram_assignment
FOR EACH ROW EXECUTE FUNCTION check_planogram_overlap();

-- 2. Migrate current product->store location links into planogram_assignment
INSERT INTO planogram_assignment (id, location_id, product_id, facings, min_qty, max_qty, is_primary, valid_from, valid_to)
SELECT
    'PGA-' || p.id || '-' || SUBSTRING(MD5(l.id) FROM 1 FOR 8),
    l.id,
    p.id,
    1,
    5,
    20,
    true,
    CURRENT_TIMESTAMP,
    NULL
FROM products p
JOIN location_codes l ON (
    UPPER(TRIM(l.code)) = UPPER(TRIM(COALESCE(p.main_store_location_code, '')))
    OR UPPER(TRIM(l.full_code)) = UPPER(TRIM(COALESCE(p.main_store_location_code, '')))
)
WHERE l.area = 'STORE'
  AND NOT EXISTS (
      SELECT 1 FROM planogram_assignment pa 
      WHERE pa.location_id = l.id AND pa.product_id = p.id
  );

-- 3. Create replenishment_task table
CREATE TABLE IF NOT EXISTS replenishment_task (
    id VARCHAR(100) PRIMARY KEY,
    product_id VARCHAR(100) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    shelf_location_id VARCHAR(100) NOT NULL REFERENCES location_codes(id) ON DELETE CASCADE,
    source_location_id VARCHAR(100) REFERENCES location_codes(id) ON DELETE SET NULL,
    suggested_qty INTEGER NOT NULL,
    requested_qty INTEGER NOT NULL,
    confirmed_qty INTEGER,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    assigned_to VARCHAR(100),
    source_rack_scanned BOOLEAN NOT NULL DEFAULT false,
    shelf_label_scanned BOOLEAN NOT NULL DEFAULT false,
    scanned_source_code VARCHAR(100),
    scanned_shelf_code VARCHAR(100),
    batch_no VARCHAR(100),
    expiry_date VARCHAR(50),
    movement_id VARCHAR(100) REFERENCES stock_movement(id) ON DELETE SET NULL,
    refill_log_id VARCHAR(100) REFERENCES refill_logs(id) ON DELETE SET NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITHOUT TIME ZONE,
    CONSTRAINT chk_rt_status CHECK (status IN ('OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED')),
    CONSTRAINT chk_rt_suggested_qty CHECK (suggested_qty > 0),
    CONSTRAINT chk_rt_requested_qty CHECK (requested_qty > 0)
);

CREATE INDEX IF NOT EXISTS idx_rt_status ON replenishment_task (status);
CREATE INDEX IF NOT EXISTS idx_rt_assigned ON replenishment_task (assigned_to);
CREATE INDEX IF NOT EXISTS idx_rt_prod ON replenishment_task (product_id);
CREATE INDEX IF NOT EXISTS idx_rt_shelf ON replenishment_task (shelf_location_id);
CREATE INDEX IF NOT EXISTS idx_rt_created ON replenishment_task (created_at DESC);
`;

fs.writeFileSync(targetPath, sql, 'utf8');
console.log('Successfully written V3 migration to', targetPath);
