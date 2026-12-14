-- =============================================================================
--  锂查查 · 种子数据（W1 样例，仅供开发与验收使用）
--  说明：
--   1. 全部使用固定 UUID，重复执行不会产生重复数据
--   2. 参数为公开资料的示意值，正式入库必须以 datasheet 复核（见合规文档 §2）
--   3. 图片只有 storage_key，实际文件在 P1 图片阶段上传至 OSS
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 品牌
-- ---------------------------------------------------------------------------
INSERT INTO brand (id, slug, name_zh, name_en, country_code, website, sort_weight) VALUES
  ('11111111-1111-4111-8111-00000000000a', 'samsung-sdi', '三星SDI', 'Samsung SDI', 'KR', 'https://www.samsungsdi.com', 10),
  ('11111111-1111-4111-8111-00000000000b', 'lg-energy', 'LG新能源', 'LG Energy Solution', 'KR', 'https://www.lgensol.com', 20),
  ('11111111-1111-4111-8111-00000000000c', 'panasonic', '松下', 'Panasonic', 'JP', 'https://www.panasonic.com', 30),
  ('11111111-1111-4111-8111-00000000000d', 'eve-energy', '亿纬锂能', 'EVE Energy', 'CN', 'https://www.evebattery.com', 40)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 媒体资产（先建，供型号主图引用）
-- ---------------------------------------------------------------------------
INSERT INTO media_asset (id, kind, storage_key, mime, width_px, height_px, alt_text, license, copyright_holder) VALUES
  ('33333333-3333-4333-8333-000000000001', 'photo', 'cells/samsung/inr21700-50e/front@1600.webp', 'image/webp', 1600, 1600, '三星 INR21700-50E 正面外观', 'original', '锂查查自摄'),
  ('33333333-3333-4333-8333-000000000002', 'photo', 'cells/samsung/inr21700-40t/front@1600.webp', 'image/webp', 1600, 1600, '三星 INR21700-40T 正面外观', 'original', '锂查查自摄'),
  ('33333333-3333-4333-8333-000000000003', 'photo', 'cells/lg/inr21700-m50l/front@1600.webp', 'image/webp', 1600, 1600, 'LG INR21700-M50L 正面外观', 'original', '锂查查自摄'),
  ('33333333-3333-4333-8333-000000000004', 'photo', 'cells/panasonic/ncr18650b/front@1600.webp', 'image/webp', 1600, 1600, '松下 NCR18650B 正面外观', 'original', '锂查查自摄'),
  ('33333333-3333-4333-8333-000000000005', 'photo', 'cells/panasonic/ncr18650ga/front@1600.webp', 'image/webp', 1600, 1600, '松下 NCR18650GA 正面外观', 'original', '锂查查自摄'),
  ('33333333-3333-4333-8333-000000000006', 'photo', 'cells/eve/ifr26650-3400/front@1600.webp', 'image/webp', 1600, 1600, '亿纬 IFR26650 正面外观', 'original', '锂查查自摄')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 电芯型号
-- contract：status='published' 时 published_at 由触发器自动写入
-- ---------------------------------------------------------------------------
INSERT INTO cell_model (
  id, slug, brand_id, model_name, model_name_norm, model_name_alt, series,
  form_factor, form_factor_code, chemistry, chemistry_detail, is_protected, terminal_type,
  nominal_voltage_v, charge_voltage_v, discharge_cutoff_v,
  capacity_typ_mah, capacity_min_mah, capacity_wh, internal_resistance_mohm,
  max_charge_current_a, max_discharge_current_a, continuous_discharge_c,
  diameter_mm, height_mm, weight_g,
  cycle_life, energy_density_wh_kg,
  temp_charge_min_c, temp_charge_max_c, temp_discharge_min_c, temp_discharge_max_c,
  certifications, specs, summary, applications, status, quality_score, source_grade
) VALUES
  (
    '22222222-2222-4222-8222-000000000001', 'samsung-sdi-inr21700-50e',
    '11111111-1111-4111-8111-00000000000a', 'INR21700-50E', 'INR21700-50E',
    ARRAY['50E'], '50E', 'cylindrical', '21700', 'NCM', 'NCM811', false, '平头',
    3.60, 4.20, 2.50, 5000, 4900, 18.00, 25.00, 3.40, 10.00, 2.00,
    21.20, 70.00, 70.00, 500, 257.0, 0, 45, -20, 60,
    ARRAY['UN38.3', 'IEC62133-2'], '{"self_discharge_pct_month": 2}'::jsonb,
    '高能量密度 21700，适合充电宝与储能，持续放电能力中等。',
    ARRAY['充电宝', '储能', '电动工具'], 'published', 92, 'A'
  ),
  (
    '22222222-2222-4222-8222-000000000002', 'samsung-sdi-inr21700-40t',
    '11111111-1111-4111-8111-00000000000a', 'INR21700-40T', 'INR21700-40T',
    ARRAY['40T'], '40T', 'cylindrical', '21700', 'NCM', 'NCM', false, '平头',
    3.60, 4.20, 2.50, 4000, 3900, 14.40, 13.00, 6.00, 35.00, 8.75,
    21.20, 70.00, 68.00, 250, 211.0, 0, 45, -20, 60,
    ARRAY['UN38.3'], '{}'::jsonb,
    '高倍率 21700，适合电动工具与大电流场景。',
    ARRAY['电动工具', '吸尘器'], 'published', 88, 'A'
  ),
  (
    '22222222-2222-4222-8222-000000000003', 'lg-energy-inr21700-m50l',
    '11111111-1111-4111-8111-00000000000b', 'INR21700-M50L', 'INR21700-M50L',
    ARRAY['M50L'], 'M50L', 'cylindrical', '21700', 'NCM', 'NCM', false, '平头',
    3.60, 4.20, 2.50, 5000, 4900, 18.00, 22.00, 3.40, 10.00, 2.00,
    21.20, 70.00, 69.00, 500, 261.0, 0, 45, -20, 60,
    ARRAY['UN38.3', 'IEC62133-2'], '{}'::jsonb,
    '容量型 21700，内阻略低于同容量竞品。',
    ARRAY['充电宝', '储能'], 'published', 90, 'A'
  ),
  (
    '22222222-2222-4222-8222-000000000004', 'panasonic-ncr18650b',
    '11111111-1111-4111-8111-00000000000c', 'NCR18650B', 'NCR18650B',
    ARRAY['NCR18650B'], NULL, 'cylindrical', '18650', 'NCA', 'NCA', false, '平头',
    3.60, 4.20, 2.50, 3400, 3300, 12.24, 40.00, 1.63, 6.80, 2.00,
    18.40, 64.90, 47.50, 500, 243.0, 0, 45, -20, 60,
    ARRAY['UN38.3'], '{}'::jsonb,
    '经典 18650 容量型电芯，广泛用于充电宝与手电。',
    ARRAY['充电宝', '手电', '储能'], 'published', 86, 'A'
  ),
  (
    '22222222-2222-4222-8222-000000000005', 'panasonic-ncr18650ga',
    '11111111-1111-4111-8111-00000000000c', 'NCR18650GA', 'NCR18650GA',
    ARRAY['NCR18650GA'], NULL, 'cylindrical', '18650', 'NCA', 'NCA', false, '平头',
    3.60, 4.20, 2.50, 3500, 3400, 12.60, 38.00, 2.00, 10.00, 2.86,
    18.40, 65.00, 48.50, 500, 259.0, 0, 45, -20, 60,
    ARRAY['UN38.3', 'IEC62133-2'], '{}'::jsonb,
    '容量与放电能力兼顾的 18650，适合电动工具与储能。',
    ARRAY['电动工具', '储能', '手电'], 'published', 89, 'A'
  ),
  (
    '22222222-2222-4222-8222-000000000006', 'eve-energy-ifr26650-3400',
    '11111111-1111-4111-8111-00000000000d', 'IFR26650-3400', 'IFR26650-3400',
    ARRAY['IFR26650'], NULL, 'cylindrical', '26650', 'LFP', '磷酸铁锂', false, '平头',
    3.20, 3.65, 2.00, 3400, 3300, 10.88, 20.00, 3.00, 10.00, 2.94,
    26.20, 65.40, 88.00, 2000, 123.0, 0, 55, -20, 65,
    ARRAY['UN38.3'], '{}'::jsonb,
    '磷酸铁锂 26650，循环寿命长，适合储能与低速车。',
    ARRAY['储能', '电动两轮车'], 'published', 84, 'A'
  )
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 型号 ↔ 图片（每个型号一张主图）
-- ---------------------------------------------------------------------------
INSERT INTO cell_media (cell_id, asset_id, view_angle, sort, is_primary) VALUES
  ('22222222-2222-4222-8222-000000000001', '33333333-3333-4333-8333-000000000001', 'front', 0, true),
  ('22222222-2222-4222-8222-000000000002', '33333333-3333-4333-8333-000000000002', 'front', 0, true),
  ('22222222-2222-4222-8222-000000000003', '33333333-3333-4333-8333-000000000003', 'front', 0, true),
  ('22222222-2222-4222-8222-000000000004', '33333333-3333-4333-8333-000000000004', 'front', 0, true),
  ('22222222-2222-4222-8222-000000000005', '33333333-3333-4333-8333-000000000005', 'front', 0, true),
  ('22222222-2222-4222-8222-000000000006', '33333333-3333-4333-8333-000000000006', 'front', 0, true)
ON CONFLICT (cell_id, asset_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 数据来源（A 级：原厂 datasheet；G1-4 要求 100% 覆盖）
-- ---------------------------------------------------------------------------
INSERT INTO data_source (id, cell_id, source_type, grade, title, publisher, url, accessed_at, license_note) VALUES
  ('44444444-4444-4444-8444-000000000001', '22222222-2222-4222-8222-000000000001', 'datasheet', 'A', 'INR21700-50E Product Specification', 'Samsung SDI', 'https://www.samsungsdi.com', '2026-12-01', '公开产品规格书，引用参数'),
  ('44444444-4444-4444-8444-000000000002', '22222222-2222-4222-8222-000000000002', 'datasheet', 'A', 'INR21700-40T Product Specification', 'Samsung SDI', 'https://www.samsungsdi.com', '2026-12-01', '公开产品规格书，引用参数'),
  ('44444444-4444-4444-8444-000000000003', '22222222-2222-4222-8222-000000000003', 'datasheet', 'A', 'INR21700-M50L Product Specification', 'LG Energy Solution', 'https://www.lgensol.com', '2026-12-01', '公开产品规格书，引用参数'),
  ('44444444-4444-4444-8444-000000000004', '22222222-2222-4222-8222-000000000004', 'datasheet', 'A', 'NCR18650B Specifications', 'Panasonic', 'https://www.panasonic.com', '2026-12-01', '公开产品规格书，引用参数'),
  ('44444444-4444-4444-8444-000000000005', '22222222-2222-4222-8222-000000000005', 'datasheet', 'A', 'NCR18650GA Specifications', 'Panasonic', 'https://www.panasonic.com', '2026-12-01', '公开产品规格书，引用参数'),
  ('44444444-4444-4444-8444-000000000006', '22222222-2222-4222-8222-000000000006', 'datasheet', 'A', 'IFR26650 3400mAh Datasheet', 'EVE Energy', 'https://www.evebattery.com', '2026-12-01', '公开产品规格书，引用参数')
ON CONFLICT (id) DO NOTHING;
