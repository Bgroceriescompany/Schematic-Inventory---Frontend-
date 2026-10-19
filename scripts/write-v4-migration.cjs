const fs = require('fs');
const path = require('path');

const migrationPath = path.resolve(__dirname, '../../Mapping-Backend/src/main/resources/db/migration/V4__fixtures_canonical_locations_and_aliases.sql');

const sql = `-- ============================================================================
-- V4__fixtures_canonical_locations_and_aliases.sql
-- Phase 3: Fixtures, canonical location code and safe import
-- ============================================================================

-- 1. Extend zones table with temp_class
ALTER TABLE zones ADD COLUMN IF NOT EXISTS temp_class VARCHAR(20) DEFAULT 'AMBIENT';

-- Ensure standard zones exist with proper temp_class
INSERT INTO zones (id, area, number, code, name_en, name_km, temp_class)
VALUES 
    ('zone-grc', 'STORE', 1, 'GRC', 'Grocery', 'គ្រឿងទេសទូទៅ', 'AMBIENT'),
    ('zone-bev', 'STORE', 2, 'BEV', 'Beverages', 'ភេសជ្ជៈ', 'AMBIENT'),
    ('zone-pro', 'STORE', 3, 'PRO', 'Special Promotion', 'ការផ្សព្វផ្សាយពិសេស', 'AMBIENT'),
    ('zone-dnd', 'STORE', 4, 'DND', 'Dairy & Deli', 'ផលិតផលទឹកដោះគោ', 'CHILLED'),
    ('zone-froz', 'STORE', 5, 'FROZ', 'Frozen Goods', 'អាហារក្លាសេ', 'FROZEN'),
    ('zone-pera', 'STORE', 6, 'PERA', 'Perishables', 'បន្លែផ្លែឈើស្រស់', 'CHILLED'),
    ('zone-hbc', 'STORE', 7, 'HBC', 'Health & Beauty Care', 'សុខភាព និងសម្រស់', 'AMBIENT'),
    ('zone-ssi', 'STORE', 8, 'SSI', 'Seasonal Items', 'ទំនិញតាមរដូវកាល', 'AMBIENT'),
    ('zone-sr-wh', 'STOCK_ROOM', 9, 'SR', 'Stock Room Warehouse', 'ឃ្លាំងស្តុកទំនិញ', 'AMBIENT'),
    ('zone-sr-cold', 'STOCK_ROOM', 10, 'SR-COLD', 'Cold Storage Room', 'ឃ្លាំងត្រជាក់', 'CHILLED'),
    ('zone-sr-froz', 'STOCK_ROOM', 11, 'SR-FREEZ', 'Freezer Storage Room', 'ឃ្លាំងកក', 'FROZEN')
ON CONFLICT (id) DO UPDATE SET 
    code = EXCLUDED.code,
    temp_class = EXCLUDED.temp_class;

-- Update existing zones matching old names if present
UPDATE zones SET temp_class = 'CHILLED' WHERE code IN ('D&D', 'DND', 'PERA') OR name_en ILIKE '%dairy%' OR name_en ILIKE '%perish%';
UPDATE zones SET temp_class = 'FROZEN' WHERE code IN ('FROZ') OR name_en ILIKE '%frozen%';
UPDATE zones SET temp_class = 'AMBIENT' WHERE temp_class IS NULL;

-- 2. Create fixtures table
CREATE TABLE IF NOT EXISTS fixtures (
    id VARCHAR(64) PRIMARY KEY,
    zone_id VARCHAR(64) REFERENCES zones(id) ON DELETE SET NULL,
    area_type VARCHAR(50) NOT NULL DEFAULT 'MAIN', -- MAIN or STOCK_ROOM
    fixture_code VARCHAR(100) NOT NULL UNIQUE,
    fixture_type VARCHAR(100) NOT NULL, -- GONDOLA, OPEN_CHILLER, LARGE_CHILLER, GLASS_DOOR_FREEZER, FRUIT_VEG_BASKET, CHEESE_DISPLAY, WINE_CABINET, CHECKOUT_RACK
    model_no VARCHAR(100),
    length_mm INTEGER,
    depth_mm INTEGER,
    height_mm INTEGER,
    temp_min_c DOUBLE PRECISION,
    temp_max_c DOUBLE PRECISION,
    tiers INTEGER DEFAULT 1,
    bays INTEGER DEFAULT 1,
    faces VARCHAR(50) DEFAULT 'A',
    name VARCHAR(255),
    name_km VARCHAR(255),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_fixture_area_type CHECK (area_type IN ('MAIN', 'STOCK_ROOM'))
);

CREATE INDEX IF NOT EXISTS idx_fixtures_code ON fixtures (fixture_code);
CREATE INDEX IF NOT EXISTS idx_fixtures_zone ON fixtures (zone_id);
CREATE INDEX IF NOT EXISTS idx_fixtures_type ON fixtures (fixture_type);
CREATE INDEX IF NOT EXISTS idx_fixtures_area ON fixtures (area_type);

-- 3. Seed Fixtures catalog
-- 3a. 36 double-sided gondola sets 1190x621x2030 (rows 01-03 with 6 bays per side, rows 04-05 with 9 bays per side)
-- Rows 01-03 (6 bays each = 18 sets)
DO $$
DECLARE
    r INT;
    b INT;
    code_val VARCHAR(100);
BEGIN
    FOR r IN 1..3 LOOP
        FOR b IN 1..6 LOOP
            code_val := 'GOND-R' || LPAD(r::text, 2, '0') || '-' || LPAD(b::text, 2, '0');
            INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
            VALUES (
                'fix-' || LOWER(code_val),
                'zone-grc',
                'MAIN',
                code_val,
                'GONDOLA',
                'DS-GOND-1190',
                1190,
                621,
                2030,
                NULL,
                NULL,
                5,
                1,
                'A,B',
                'Gondola Row ' || LPAD(r::text, 2, '0') || ' Bay ' || LPAD(b::text, 2, '0'),
                'ធ្នើរ Gondola ជួរទី ' || r || ' ចន្លោះទី ' || b
            )
            ON CONFLICT (fixture_code) DO NOTHING;
        END LOOP;
    END LOOP;

    -- Rows 04-05 (9 bays each = 18 sets)
    FOR r IN 4..5 LOOP
        FOR b IN 1..9 LOOP
            code_val := 'GOND-R' || LPAD(r::text, 2, '0') || '-' || LPAD(b::text, 2, '0');
            INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
            VALUES (
                'fix-' || LOWER(code_val),
                'zone-grc',
                'MAIN',
                code_val,
                'GONDOLA',
                'DS-GOND-1190',
                1190,
                621,
                2030,
                NULL,
                NULL,
                5,
                1,
                'A,B',
                'Gondola Row ' || LPAD(r::text, 2, '0') || ' Bay ' || LPAD(b::text, 2, '0'),
                'ធ្នើរ Gondola ជួរទី ' || r || ' ចន្លោះទី ' || b
            )
            ON CONFLICT (fixture_code) DO NOTHING;
        END LOOP;
    END LOOP;
END $$;

-- 3b. 10 open chillers 1310x751x2030 at 1-7C
DO $$
DECLARE
    i INT;
    code_val VARCHAR(100);
BEGIN
    FOR i IN 1..10 LOOP
        code_val := 'CHILL-' || LPAD(i::text, 2, '0');
        INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
        VALUES (
            'fix-' || LOWER(code_val),
            'zone-dnd',
            'MAIN',
            code_val,
            'OPEN_CHILLER',
            'OC-1310-2030',
            1310,
            751,
            2030,
            1.0,
            7.0,
            4,
            1,
            'A',
            'Open Chiller ' || LPAD(i::text, 2, '0'),
            'ទូត្រជាក់បើកមុខ ' || LPAD(i::text, 2, '0')
        )
        ON CONFLICT (fixture_code) DO NOTHING;
    END LOOP;
END $$;

-- 3c. 3 chillers 3750 mm (1-7C)
DO $$
DECLARE
    i INT;
    code_val VARCHAR(100);
BEGIN
    FOR i IN 1..3 LOOP
        code_val := 'CHILL-LG-' || LPAD(i::text, 2, '0');
        INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
        VALUES (
            'fix-' || LOWER(code_val),
            'zone-dnd',
            'MAIN',
            code_val,
            'LARGE_CHILLER',
            'LC-3750-MAX',
            3750,
            950,
            2030,
            1.0,
            7.0,
            4,
            3,
            'A',
            'Large Multideck Chiller 3750mm #' || i,
            'ទូត្រជាក់ធំ ៣៧៥០មម លេខ ' || i
        )
        ON CONFLICT (fixture_code) DO NOTHING;
    END LOOP;
END $$;

-- 3d. Glass-door freezers (commercial frozen spec confirmed: -22°C to -18°C)
DO $$
DECLARE
    i INT;
    code_val VARCHAR(100);
BEGIN
    FOR i IN 1..4 LOOP
        code_val := 'FREEZ-' || LPAD(i::text, 2, '0');
        INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
        VALUES (
            'fix-' || LOWER(code_val),
            'zone-froz',
            'MAIN',
            code_val,
            'GLASS_DOOR_FREEZER',
            'GDF-COMM-FREEZ',
            1560,
            850,
            2030,
            -22.0,
            -18.0,
            5,
            2,
            'A',
            'Glass-Door Display Freezer #' || i,
            'ទូកកកញ្ចក់ពាណិជ្ជកម្ម លេខ ' || i
        )
        ON CONFLICT (fixture_code) DO NOTHING;
    END LOOP;
END $$;

-- 3e. Fruit & veg baskets (ambient, 2 tiers)
DO $$
DECLARE
    i INT;
    code_val VARCHAR(100);
BEGIN
    FOR i IN 1..6 LOOP
        code_val := 'FV-BASKET-' || LPAD(i::text, 2, '0');
        INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
        VALUES (
            'fix-' || LOWER(code_val),
            'zone-pera',
            'MAIN',
            code_val,
            'FRUIT_VEG_BASKET',
            'FV-TIER2-WOOD',
            1200,
            800,
            1100,
            15.0,
            25.0,
            2,
            1,
            'A',
            'Fruit & Veg Tiered Basket Unit #' || i,
            'កន្ត្រកដាក់បន្លែផ្លែឈើពីរថ្នាក់ លេខ ' || i
        )
        ON CONFLICT (fixture_code) DO NOTHING;
    END LOOP;
END $$;

-- 3f. Cheese fixture (chilled 2-6C)
INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
VALUES 
    ('fix-cheese-01', 'zone-dnd', 'MAIN', 'CHEESE-01', 'CHEESE_DISPLAY', 'CHS-DELI-1500', 1500, 850, 1400, 2.0, 6.0, 4, 1, 'A', 'Artisan Cheese Display Cabinet 01', 'ទូដាក់ប្រូម៉ាពិសេស ០១'),
    ('fix-cheese-02', 'zone-dnd', 'MAIN', 'CHEESE-02', 'CHEESE_DISPLAY', 'CHS-DELI-1500', 1500, 850, 1400, 2.0, 6.0, 4, 1, 'A', 'Artisan Cheese Display Cabinet 02', 'ទូដាក់ប្រូម៉ាពិសេស ០២')
ON CONFLICT (fixture_code) DO NOTHING;

-- 3g. Wine cabinet (climate-controlled 12-16C)
INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
VALUES 
    ('fix-wine-01', 'zone-bev', 'MAIN', 'WINE-01', 'WINE_CABINET', 'WC-CELLAR-1200', 1200, 650, 2000, 12.0, 16.0, 5, 1, 'A', 'Premium Wine Cellar Cabinet 01', 'ទូស្រាពិសេសរក្សាសីតុណ្ហភាព ០១'),
    ('fix-wine-02', 'zone-bev', 'MAIN', 'WINE-02', 'WINE_CABINET', 'WC-CELLAR-1200', 1200, 650, 2000, 12.0, 16.0, 5, 1, 'A', 'Premium Wine Cellar Cabinet 02', 'ទូស្រាពិសេសរក្សាសីតុណ្ហភាព ០២')
ON CONFLICT (fixture_code) DO NOTHING;

-- 3h. 3 checkout racks DISP01-03 (faces A front, B left, C right, levels A-E)
INSERT INTO fixtures (id, zone_id, area_type, fixture_code, fixture_type, model_no, length_mm, depth_mm, height_mm, temp_min_c, temp_max_c, tiers, bays, faces, name, name_km)
VALUES 
    ('fix-disp01', 'zone-pro', 'MAIN', 'DISP01', 'CHECKOUT_RACK', 'CR-TRIP-FACE', 900, 450, 1400, NULL, NULL, 5, 1, 'A,B,C', 'Checkout Counter Display Rack DISP01', 'ធ្នើរគិតលុយ DISP01 (មុខ៣)'),
    ('fix-disp02', 'zone-pro', 'MAIN', 'DISP02', 'CHECKOUT_RACK', 'CR-TRIP-FACE', 900, 450, 1400, NULL, NULL, 5, 1, 'A,B,C', 'Checkout Counter Display Rack DISP02', 'ធ្នើរគិតលុយ DISP02 (មុខ៣)'),
    ('fix-disp03', 'zone-pro', 'MAIN', 'DISP03', 'CHECKOUT_RACK', 'CR-TRIP-FACE', 900, 450, 1400, NULL, NULL, 5, 1, 'A,B,C', 'Checkout Counter Display Rack DISP03', 'ធ្នើរគិតលុយ DISP03 (មុខ៣)')
ON CONFLICT (fixture_code) DO NOTHING;

-- 4. Extend location_codes table with canonical_code, fixture_id, face, and staff_guide_name
ALTER TABLE location_codes ADD COLUMN IF NOT EXISTS canonical_code VARCHAR(150);
ALTER TABLE location_codes ADD COLUMN IF NOT EXISTS fixture_id VARCHAR(64) REFERENCES fixtures(id) ON DELETE SET NULL;
ALTER TABLE location_codes ADD COLUMN IF NOT EXISTS face VARCHAR(20) DEFAULT 'A';
ALTER TABLE location_codes ADD COLUMN IF NOT EXISTS staff_guide_name VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_loc_canonical ON location_codes (canonical_code);
CREATE INDEX IF NOT EXISTS idx_loc_fixture_id ON location_codes (fixture_id);

-- 5. Create location_alias table
CREATE TABLE IF NOT EXISTS location_alias (
    id VARCHAR(64) PRIMARY KEY,
    location_id VARCHAR(64) NOT NULL REFERENCES location_codes(id) ON DELETE CASCADE,
    alias_code VARCHAR(150) NOT NULL UNIQUE,
    scheme VARCHAR(50) NOT NULL, -- CANONICAL, OLD_APP, WORKBOOK, STAFF_GUIDE, BARCODE
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_alias_code ON location_alias (alias_code);
CREATE INDEX IF NOT EXISTS idx_alias_loc_id ON location_alias (location_id);
CREATE INDEX IF NOT EXISTS idx_alias_scheme ON location_alias (scheme);

-- 6. Backfill location_alias and canonical_code for existing location_codes
DO $$
DECLARE
    r RECORD;
    cleaned_zone VARCHAR(50);
    shelf_letter VARCHAR(20);
    canonical VARCHAR(150);
    staff_name VARCHAR(255);
    fixture_tag VARCHAR(50);
    bay_str VARCHAR(50);
BEGIN
    FOR r IN SELECT * FROM location_codes LOOP
        -- Derive clean 2-4 uppercase letter zone
        cleaned_zone := UPPER(REGEXP_REPLACE(COALESCE(r.zone, 'GRC'), '[^A-Z0-9]', '', 'g'));
        IF cleaned_zone = 'DD' OR cleaned_zone = 'DND' THEN
            cleaned_zone := 'DND';
        ELSIF cleaned_zone = 'SRWAREHOUSE' OR cleaned_zone = 'SR' THEN
            cleaned_zone := 'SR';
        ELSIF LENGTH(cleaned_zone) > 4 THEN
            cleaned_zone := SUBSTRING(cleaned_zone FROM 1 FOR 4);
        ELSIF LENGTH(cleaned_zone) < 2 THEN
            cleaned_zone := 'GRC';
        END IF;

        -- Convert shelf (e.g. S01, S1, S02) to letter (A, B, C...)
        IF r.shelf ~ '^[Ss]?[0-9]+$' THEN
            DECLARE
                shelf_num INT := REGEXP_REPLACE(r.shelf, '[^0-9]', '', 'g')::int;
            BEGIN
                IF shelf_num >= 1 AND shelf_num <= 26 THEN
                    shelf_letter := CHR(64 + shelf_num);
                ELSE
                    shelf_letter := 'A';
                END IF;
            END;
        ELSE
            shelf_letter := 'A';
        END IF;

        -- Format bay (e.g. B01, B02 or R1-G1)
        IF r.bay IS NOT NULL AND r.bay ~ '[0-9]+' THEN
            bay_str := LPAD(REGEXP_REPLACE(r.bay, '[^0-9]', '', 'g'), 2, '0');
        ELSE
            bay_str := '01';
        END IF;

        fixture_tag := UPPER(REGEXP_REPLACE(COALESCE(r.aisle, 'G01'), '[^A-Z0-9]', '', 'g'));
        IF LENGTH(fixture_tag) = 0 THEN
            fixture_tag := 'G01';
        END IF;

        canonical := 'BG01-' || cleaned_zone || '-' || fixture_tag || '-A-B' || bay_str || '-' || shelf_letter;
        staff_name := cleaned_zone || ' • ' || fixture_tag || ' Bay ' || bay_str || ' Shelf ' || shelf_letter;

        -- Update location_codes row
        UPDATE location_codes 
        SET canonical_code = canonical,
            staff_guide_name = staff_name,
            face = 'A'
        WHERE id = r.id;

        -- Insert Aliases:
        -- 1. Canonical alias
        INSERT INTO location_alias (id, location_id, alias_code, scheme)
        VALUES ('alias-can-' || r.id, r.id, canonical, 'CANONICAL')
        ON CONFLICT (alias_code) DO NOTHING;

        -- 2. Old app format alias (code)
        IF r.code IS NOT NULL AND r.code <> '' AND r.code <> canonical THEN
            INSERT INTO location_alias (id, location_id, alias_code, scheme)
            VALUES ('alias-old-' || r.id, r.id, r.code, 'OLD_APP')
            ON CONFLICT (alias_code) DO NOTHING;
        END IF;

        -- 3. Workbook format alias (full_code)
        IF r.full_code IS NOT NULL AND r.full_code <> '' AND r.full_code <> canonical AND r.full_code <> r.code THEN
            INSERT INTO location_alias (id, location_id, alias_code, scheme)
            VALUES ('alias-wb-' || r.id, r.id, r.full_code, 'WORKBOOK')
            ON CONFLICT (alias_code) DO NOTHING;
        END IF;

        -- 4. Barcode alias
        IF r.barcode IS NOT NULL AND r.barcode <> '' AND r.barcode <> canonical AND r.barcode <> r.code AND r.barcode <> r.full_code THEN
            INSERT INTO location_alias (id, location_id, alias_code, scheme)
            VALUES ('alias-bc-' || r.id, r.id, r.barcode, 'BARCODE')
            ON CONFLICT (alias_code) DO NOTHING;
        END IF;

        -- 5. Staff guide alias
        INSERT INTO location_alias (id, location_id, alias_code, scheme)
        VALUES ('alias-sg-' || r.id, r.id, staff_name, 'STAFF_GUIDE')
        ON CONFLICT (alias_code) DO NOTHING;
    END LOOP;
END $$;
`;

fs.writeFileSync(migrationPath, sql, 'utf8');
console.log('Successfully written V4 migration file:', migrationPath);
