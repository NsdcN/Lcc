-- =============================================================================
--  锂查查 · Lithium Cell Catalog（LCC）
--  数据库 Schema  v1.1  |  PostgreSQL 16+
-- -----------------------------------------------------------------------------
--  设计要点：
--   1. 三层数据单元：brand（品牌） → cell_model（电芯型号） → cell_media / data_source
--   2. 参数采用「混合模型」：
--        - 高频筛选参数 → 独立数值列（可建 B-Tree 索引，支持范围查询）
--        - 长尾参数     → specs JSONB（免改表扩展）
--        - 需入参数字典/带单位的 → cell_spec_value（EAV，支撑动态筛选器）
--   3. 所有参数字段均允许 NULL：未知 ≠ 0，前端须区分「未收录」与「值为零」
--   4. 数据可溯源：每个型号通过 data_source 关联来源（原厂 datasheet / 代理商 / 实测…）
--   5. 读多写少：发布态数据走 v_cell_read 读模型 + CDN/Redis 缓存
--   6. 离线同步：change_feed 自增游标 + release_package 全量数据包
--   7. 软删除：deleted_at，避免破坏历史纠错与来源引用
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pg_trgm;    -- 型号模糊搜索 / 拼写容错

-- zhparser（中文分词，可选）：未安装时用 pg_trgm + ILIKE 兜底
-- CREATE EXTENSION IF NOT EXISTS zhparser;

-- -----------------------------------------------------------------------------
-- 枚举类型
-- -----------------------------------------------------------------------------
CREATE TYPE cell_form_factor AS ENUM (
  'cylindrical',   -- 圆柱（18650/21700/4680…）
  'prismatic',     -- 方形铝壳/钢壳
  'pouch',         -- 软包（聚合物锂电）
  'coin',          -- 扣式/纽扣
  'pack'           -- 成品电池组（P1，单独表见 battery_pack）
);

CREATE TYPE chemistry_family AS ENUM (
  'LCO', 'NCM', 'NCA', 'LMO', 'LFP', 'LTO', 'NA_ION', 'LI_PRIMARY', 'OTHER'
);
COMMENT ON TYPE chemistry_family IS
  'LCO=钴酸锂 NCM=三元 NCA=镍钴铝 LMO=锰酸锂 LFP=磷酸铁锂 LTO=钛酸锂 NA_ION=钠离子 LI_PRIMARY=一次锂电';

CREATE TYPE publish_status AS ENUM ('draft', 'in_review', 'published', 'archived');

CREATE TYPE source_grade AS ENUM ('A', 'B', 'C', 'D', 'E');
COMMENT ON TYPE source_grade IS
  'A=原厂datasheet B=授权代理商/原厂销售页 C=行业媒体/经销商 D=用户贡献 E=本站实测';

CREATE TYPE media_kind AS ENUM (
  'photo', 'dimension_drawing', 'render_3d', 'video', 'datasheet', 'logo'
);
COMMENT ON TYPE media_kind IS 'photo=实拍/官图 dimension_drawing=尺寸标注图 render_3d=glTF 模型';

CREATE TYPE view_angle AS ENUM ('front', 'side', 'top', 'angle45', 'detail', 'pack', 'other');

CREATE TYPE relation_type AS ENUM (
  'equivalent',    -- 同规格可互换
  'replacement',   -- 可替代（参数接近，需说明差异）
  'upgrade',       -- 更高容量/倍率
  'same_form_factor'
);

CREATE TYPE feedback_category AS ENUM (
  'wrong_param', 'missing_image', 'wrong_image', 'duplicate', 'bad_source', 'other'
);

CREATE TYPE feedback_status AS ENUM ('open', 'accepted', 'rejected', 'fixed');

CREATE TYPE entity_op AS ENUM ('insert', 'update', 'delete');

-- -----------------------------------------------------------------------------
-- 1. 品牌
-- -----------------------------------------------------------------------------
CREATE TABLE brand (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text        NOT NULL UNIQUE,
  name_zh         text,
  name_en         text        NOT NULL,
  country_code    char(2),                       -- ISO 3166-1 alpha-2
  founded_year    smallint,
  website         text,
  logo_asset_id   uuid,                          -- 外键后置，见文件末尾
  intro           text,
  meta            jsonb       NOT NULL DEFAULT '{}'::jsonb,
  is_active       boolean     NOT NULL DEFAULT true,
  sort_weight     integer     NOT NULL DEFAULT 100,  -- 数字越小越靠前
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brand_slug_fmt CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
COMMENT ON TABLE brand IS '电芯品牌，如 三星SDI / 松下 / 宁德时代 / 亿纬锂能';

CREATE TABLE brand_alias (
  id        bigserial PRIMARY KEY,
  brand_id  uuid NOT NULL REFERENCES brand(id) ON DELETE CASCADE,
  alias     text NOT NULL,                       -- 中文名、旧名、俗称
  UNIQUE (brand_id, alias)
);
CREATE INDEX idx_brand_alias_trgm ON brand_alias USING gin (alias gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- 2. 电芯型号（核心表）
-- -----------------------------------------------------------------------------
CREATE TABLE cell_model (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                  text NOT NULL UNIQUE,   -- 三星 INR21700-50E → samsung-inr21700-50e
  brand_id              uuid NOT NULL REFERENCES brand(id),

  -- 标识
  model_name            text NOT NULL,           -- 原厂型号原文，保留大小写与连字符
  model_name_norm       text NOT NULL,           -- 归一化：大写、去空格/斜杠，用于精确匹配与去重
  model_name_alt        text[],                  -- 别名、简写：{ "50E", "INR21700-50E" }
  series                text,                    -- 产品系列，如 "50E" / "P42A"
  form_factor           cell_form_factor NOT NULL,
  form_factor_code      text,                    -- 外形代码：18650 / 21700 / 4680，非圆柱可空
  chemistry             chemistry_family NOT NULL,
  chemistry_detail      text,                    -- "NCM811" / "LFP(磷酸铁锂)" 等自由描述
  is_protected          boolean NOT NULL DEFAULT false,  -- 是否带保护板
  terminal_type         text,                    -- 平头/尖头/带螺柱/焊片

  -- 电气参数
  nominal_voltage_v     numeric(5,2),            -- 标称电压
  charge_voltage_v      numeric(5,2),            -- 充电截止电压
  discharge_cutoff_v    numeric(5,2),            -- 放电截止电压
  capacity_typ_mah      integer,                 -- 典型容量
  capacity_min_mah      integer,                 -- 最小容量（原厂规格下限）
  capacity_wh           numeric(8,2),            -- 额定能量，未给出时可由 V × Ah 估算并标注
  internal_resistance_mohm numeric(7,2),         -- 内阻（注明 AC 1kHz）
  max_charge_current_a  numeric(7,2),
  max_discharge_current_a numeric(7,2),          -- 最大持续放电
  max_pulse_discharge_a numeric(7,2),            -- 脉冲放电（秒级）
  continuous_discharge_c numeric(6,2),           -- 倍率 C
  recommended_charge_c  numeric(6,2),

  -- 机械尺寸（mm）
  diameter_mm           numeric(6,2),
  height_mm             numeric(6,2),            -- 圆柱总高
  with_protection_height_mm numeric(6,2),        -- 带保护板总高（替换场景关键）
  length_mm             numeric(6,2),            -- 方形/软包长
  width_mm              numeric(6,2),            -- 方形/软包宽
  thickness_mm          numeric(6,2),            -- 软包厚
  weight_g              numeric(7,2),

  -- 寿命与环境
  cycle_life            integer,                 -- 循环次数
  cycle_life_dod        numeric(4,2) DEFAULT 1.00,  -- 测试放电深度，1.00=100% DOD
  cycle_life_soh        numeric(4,1) DEFAULT 80.0,  -- 寿命终止容量保持率 %
  energy_density_wh_kg  numeric(6,1),
  power_density_w_kg    numeric(6,1),
  temp_charge_min_c     smallint,
  temp_charge_max_c     smallint,
  temp_discharge_min_c  smallint,
  temp_discharge_max_c  smallint,
  temp_storage_min_c    smallint,
  temp_storage_max_c    smallint,

  -- 认证（标准号数组，如 {"UN38.3","IEC62133-2","GB31241-2022"}）
  certifications        text[] NOT NULL DEFAULT '{}',

  -- 扩展与检索
  specs                 jsonb NOT NULL DEFAULT '{}'::jsonb,
  search_keywords       text,                    -- 人工维护的检索词："18650 三元 动力 电池"
  summary               text,                    -- 一句话卖点/典型用途（120 字内）
  applications          text[],                  -- 典型应用：{"充电宝","电动工具","两轮车"}

  -- 治理字段
  status                publish_status NOT NULL DEFAULT 'draft',
  quality_score         smallint NOT NULL DEFAULT 0,   -- 0-100，由完整度规则自动计算
  source_grade          source_grade,                  -- 最高可信来源等级（冗余，便于排序）
  version               integer NOT NULL DEFAULT 1,    -- 每次更新 +1，用于 ETag 与增量同步
  published_at          timestamptz,
  created_by            uuid,
  updated_by            uuid,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  deleted_at            timestamptz,

  CONSTRAINT cell_capacity_positive CHECK (capacity_typ_mah IS NULL OR capacity_typ_mah > 0),
  CONSTRAINT cell_voltage_range    CHECK (nominal_voltage_v IS NULL OR nominal_voltage_v BETWEEN 1.0 AND 5.0),
  CONSTRAINT cell_diameter_range   CHECK (diameter_mm IS NULL OR diameter_mm BETWEEN 3 AND 200),
  CONSTRAINT cell_published_has_date CHECK (status <> 'published' OR published_at IS NOT NULL)
);

COMMENT ON TABLE  cell_model IS '电芯型号主表：一个可独立购买的型号一行（如 INR21700-50E）';
COMMENT ON COLUMN cell_model.model_name_norm IS '归一化型号，用于去重与精确匹配；唯一性约束见下方索引';
COMMENT ON COLUMN cell_model.specs          IS '长尾参数扩展位，如 {"脉冲放电时长_s":10,"自放电率_%/月":2}';
COMMENT ON COLUMN cell_model.quality_score  IS '参数完整度评分，由 fn_calc_quality_score 计算，低于 60 不进入推荐位';

-- 同一品牌下归一化型号唯一（软删除行除外）
CREATE UNIQUE INDEX uq_cell_brand_model_norm
  ON cell_model (brand_id, model_name_norm)
  WHERE deleted_at IS NULL;

-- 列表页与筛选的主索引（仅发布态参与）
CREATE INDEX idx_cell_published
  ON cell_model (status, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_cell_form_factor  ON cell_model (form_factor, form_factor_code);
CREATE INDEX idx_cell_chemistry    ON cell_model (chemistry);
CREATE INDEX idx_cell_voltage      ON cell_model (nominal_voltage_v);
CREATE INDEX idx_cell_capacity     ON cell_model (capacity_typ_mah);
CREATE INDEX idx_cell_diameter     ON cell_model (diameter_mm);
CREATE INDEX idx_cell_height       ON cell_model (height_mm);
CREATE INDEX idx_cell_c_rate       ON cell_model (continuous_discharge_c);

-- 型号模糊搜索（"21700 50E"、"INR2170" 等半截输入）
CREATE INDEX idx_cell_model_trgm
  ON cell_model USING gin (model_name_norm gin_trgm_ops);
CREATE INDEX idx_cell_keywords_trgm
  ON cell_model USING gin (search_keywords gin_trgm_ops);

-- 长尾参数检索
CREATE INDEX idx_cell_specs ON cell_model USING gin (specs jsonb_path_ops);

-- 版本游标（增量同步）
CREATE INDEX idx_cell_version ON cell_model (version);

-- -----------------------------------------------------------------------------
-- 3. 参数字典（驱动前端动态筛选器与参数录入表单）
-- -----------------------------------------------------------------------------
CREATE TABLE spec_definition (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spec_key      text NOT NULL UNIQUE,        -- "internal_resistance_mohm"
  name_zh       text NOT NULL,               -- "交流内阻"
  name_en       text,
  category      text NOT NULL,               -- 电气/机械/环境与寿命/安全与认证/标识
  unit          text,                        -- "mΩ" / "mAh" / "℃"
  value_type    text NOT NULL DEFAULT 'number'
                CHECK (value_type IN ('number', 'integer', 'text', 'boolean', 'enum')),
  enum_options  jsonb,                       -- value_type=enum 时的候选值
  filterable    boolean NOT NULL DEFAULT true,
  comparable    boolean NOT NULL DEFAULT true,   -- 是否进入对比表
  is_core       boolean NOT NULL DEFAULT false,  -- 核心参数（详情页首屏展示）
  higher_is_better boolean,                  -- 对比页差异高亮方向
  sort_order    integer NOT NULL DEFAULT 100,
  description   text
);
COMMENT ON TABLE spec_definition IS '参数字典：新增参数只加一行，前端筛选器自动生成';

-- -----------------------------------------------------------------------------
-- 4. 参数数值（EAV，仅承载需要动态筛选/对比的项）
-- -----------------------------------------------------------------------------
CREATE TABLE cell_spec_value (
  cell_id     uuid NOT NULL REFERENCES cell_model(id) ON DELETE CASCADE,
  spec_id     uuid NOT NULL REFERENCES spec_definition(id) ON DELETE CASCADE,
  value_num   numeric,
  value_text  text,
  value_bool  boolean,
  unit        text,
  note        text,                               -- 测试条件："0.2C, 25℃"
  PRIMARY KEY (cell_id, spec_id)
);
CREATE INDEX idx_spec_value_filter ON cell_spec_value (spec_id, value_num);

-- -----------------------------------------------------------------------------
-- 5. 媒体资产（外观展示的核心）
-- -----------------------------------------------------------------------------
CREATE TABLE media_asset (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind             media_kind NOT NULL,
  storage_key      text NOT NULL,             -- OSS 对象键：cells/samsung/inr21700-50e/front@1600.webp
  mime             text NOT NULL,
  width_px         integer,
  height_px        integer,
  bytes            integer,
  blurhash         text,                      -- 小程序/Flutter 占位图
  variants         jsonb NOT NULL DEFAULT '{}'::jsonb,  -- {"320":"...","800":"...","1600":"..."}
  alt_text         text,                      -- 无障碍与 SEO
  -- 版权与合规（关键：图片是最易踩雷的资产）
  license          text,                      -- "original" / "authorized" / "CC-BY-4.0" / "fair-use"
  copyright_holder text,
  source_url       text,
  captured_by      text,
  has_watermark    boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN media_asset.license IS '必须填写；未注明授权的图片不得上线，见《数据来源与合规风险》';

CREATE TABLE cell_media (
  id         bigserial PRIMARY KEY,
  cell_id    uuid NOT NULL REFERENCES cell_model(id) ON DELETE CASCADE,
  asset_id   uuid NOT NULL REFERENCES media_asset(id),
  view_angle view_angle NOT NULL DEFAULT 'other',
  sort       integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  UNIQUE (cell_id, asset_id)
);
-- 每个型号最多一张主图
CREATE UNIQUE INDEX uq_cell_primary_media
  ON cell_media (cell_id) WHERE is_primary;

CREATE INDEX idx_cell_media_cell ON cell_media (cell_id, sort);

-- 图片尺寸标注（在图上叠加的尺寸线，供前端 SVG 渲染）
CREATE TABLE dimension_annotation (
  id          bigserial PRIMARY KEY,
  asset_id    uuid NOT NULL REFERENCES media_asset(id) ON DELETE CASCADE,
  label       text NOT NULL,             -- "Ø21.2"
  value_mm    numeric(7,2) NOT NULL,
  -- 归一化坐标（0~1），与图片分辨率解耦
  x1          numeric(5,4) NOT NULL,
  y1          numeric(5,4) NOT NULL,
  x2          numeric(5,4) NOT NULL,
  y2          numeric(5,4) NOT NULL,
  axis        text NOT NULL DEFAULT 'linear' CHECK (axis IN ('linear', 'diameter'))
);

-- -----------------------------------------------------------------------------
-- 6. 数据来源（可溯源性，产品的信任基础）
-- -----------------------------------------------------------------------------
CREATE TABLE data_source (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cell_id      uuid REFERENCES cell_model(id) ON DELETE CASCADE,  -- NULL=通用来源
  source_type  text NOT NULL,            -- datasheet / official_site / distributor / media / user / test
  grade        source_grade NOT NULL,
  title        text NOT NULL,
  publisher    text,
  url          text,
  accessed_at  date NOT NULL DEFAULT current_date,
  license_note text,                     -- 引用授权说明
  file_asset_id uuid REFERENCES media_asset(id),
  note         text,
  created_by   uuid,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_source_cell ON data_source (cell_id);

-- -----------------------------------------------------------------------------
-- 7. 型号关系（替代/等效 —— 维修替换场景的核心价值）
-- -----------------------------------------------------------------------------
CREATE TABLE cell_relation (
  cell_id       uuid NOT NULL REFERENCES cell_model(id) ON DELETE CASCADE,
  related_id    uuid NOT NULL REFERENCES cell_model(id) ON DELETE CASCADE,
  relation      relation_type NOT NULL,
  confidence    smallint NOT NULL DEFAULT 80 CHECK (confidence BETWEEN 0 AND 100),
  note          text,                     -- "内阻略高，大电流场景不推荐"
  reviewed_by   uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cell_id, related_id, relation),
  CHECK (cell_id <> related_id)
);
CREATE INDEX idx_relation_related ON cell_relation (related_id);

-- -----------------------------------------------------------------------------
-- 8. 成品电池组/应用产品（P1）
-- -----------------------------------------------------------------------------
CREATE TABLE battery_pack (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug           text NOT NULL UNIQUE,
  brand_id       uuid REFERENCES brand(id),
  name           text NOT NULL,
  configuration  text,                   -- "3S2P" / "10S4P"
  series_cells   smallint,
  parallel_cells smallint,
  cell_id        uuid REFERENCES cell_model(id),   -- 所用裸电芯
  nominal_voltage_v numeric(6,2),
  capacity_wh    numeric(8,2),
  capacity_ah    numeric(8,2),
  bms_desc       text,
  applications   text[],
  status         publish_status NOT NULL DEFAULT 'draft',
  specs          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz
);

-- -----------------------------------------------------------------------------
-- 9. 用户与行为（最小化采集，见合规文档）
-- -----------------------------------------------------------------------------
CREATE TABLE app_user (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform       text NOT NULL CHECK (platform IN ('weapp', 'ios', 'android', 'web')),
  open_id        text,                   -- 微信 openid（仅小程序）
  union_id       text,
  device_id      text,                   -- 匿名设备标识（App/H5 免登录）
  nickname       text,
  avatar_url     text,
  consent_version text,                  -- 隐私政策同意版本
  consent_at     timestamptz,
  is_blocked     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz
);
CREATE UNIQUE INDEX uq_user_openid   ON app_user (open_id) WHERE open_id IS NOT NULL;
CREATE UNIQUE INDEX uq_user_device   ON app_user (platform, device_id) WHERE device_id IS NOT NULL;

CREATE TABLE favorite (
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  cell_id    uuid NOT NULL REFERENCES cell_model(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, cell_id)
);

CREATE TABLE view_history (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  cell_id    uuid NOT NULL REFERENCES cell_model(id) ON DELETE CASCADE,
  viewed_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_history_user_time ON view_history (user_id, viewed_at DESC);

-- 对比记录（未登录也可用，前端本地存；登录后云同步）
CREATE TABLE comparison_set (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  name       text,
  cell_ids   uuid[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comparison_size CHECK (cardinality(cell_ids) BETWEEN 2 AND 4)
);

-- 统计与纠错
-- 注意：分区表的主键必须包含分区键 created_at，故使用复合主键
CREATE TABLE search_log (
  id            bigserial NOT NULL,
  keyword       text,
  platform      text,
  user_id       uuid,
  result_count  integer,
  clicked_cell  uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- 首月分区（生产环境按 cron 预建未来 3 个月）
CREATE TABLE search_log_2026_12 PARTITION OF search_log
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

CREATE TABLE feedback (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cell_id        uuid REFERENCES cell_model(id) ON DELETE SET NULL,
  user_id        uuid REFERENCES app_user(id) ON DELETE SET NULL,
  category       feedback_category NOT NULL,
  field_key      text,
  current_value  text,
  suggested_value text,
  evidence_url   text,
  message        text,
  status         feedback_status NOT NULL DEFAULT 'open',
  handled_by     uuid,
  resolution     text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_feedback_status ON feedback (status, created_at);

-- -----------------------------------------------------------------------------
-- 10. 后台账号与审计
-- -----------------------------------------------------------------------------
CREATE TABLE admin_user (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username      text NOT NULL UNIQUE,
  password_hash text NOT NULL,           -- argon2id
  display_name  text,
  role          text NOT NULL DEFAULT 'editor'
                CHECK (role IN ('viewer', 'editor', 'reviewer', 'admin')),
  is_active     boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  actor_id    uuid REFERENCES admin_user(id),
  actor_name  text,
  action      text NOT NULL,             -- cell.publish / cell.update / media.delete
  entity_type text,
  entity_id   text,
  before      jsonb,
  after       jsonb,
  ip          inet,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_entity ON audit_log (entity_type, entity_id, created_at DESC);

CREATE TABLE import_batch (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  filename    text NOT NULL,
  operator_id uuid REFERENCES admin_user(id),
  total_rows  integer NOT NULL DEFAULT 0,
  ok_rows     integer NOT NULL DEFAULT 0,
  fail_rows   integer NOT NULL DEFAULT 0,
  status      text NOT NULL DEFAULT 'processing'
              CHECK (status IN ('processing', 'done', 'failed')),
  report      jsonb,                     -- 逐行错误报告
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 11. 增量同步（离线速查包）
-- -----------------------------------------------------------------------------
CREATE TABLE change_feed (
  seq        bigserial PRIMARY KEY,      -- 游标
  entity     text NOT NULL,              -- cell / cell_media / brand
  entity_id  uuid NOT NULL,
  op         entity_op NOT NULL,
  version    integer,
  payload    jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_change_feed_entity ON change_feed (entity, seq);

CREATE TABLE release_package (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data_version text NOT NULL UNIQUE,     -- "2026.12.01-01"
  cell_count   integer NOT NULL,
  file_key     text NOT NULL,            -- OSS: packages/cells-2026.12.01-01.sqlite.zst
  bytes        bigint,
  checksum     text,                     -- sha256
  min_app_version text,
  published_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 12. 读模型视图（供 API 列表/详情使用，避免 N+1）
-- -----------------------------------------------------------------------------
CREATE VIEW v_cell_read AS
SELECT
  c.id,
  c.slug,
  c.model_name,
  c.model_name_norm,
  c.series,
  c.form_factor,
  c.form_factor_code,
  c.chemistry,
  c.chemistry_detail,
  c.nominal_voltage_v,
  c.capacity_typ_mah,
  c.capacity_wh,
  c.continuous_discharge_c,
  c.max_discharge_current_a,
  c.diameter_mm,
  c.height_mm,
  c.length_mm,
  c.width_mm,
  c.thickness_mm,
  c.weight_g,
  c.cycle_life,
  c.is_protected,
  c.energy_density_wh_kg,
  c.summary,
  c.applications,
  c.quality_score,
  c.version,
  c.published_at,
  b.id            AS brand_id,
  b.slug          AS brand_slug,
  b.name_zh       AS brand_name_zh,
  b.name_en       AS brand_name_en,
  (SELECT cm.asset_id
     FROM cell_media cm
    WHERE cm.cell_id = c.id AND cm.is_primary
    LIMIT 1)      AS primary_asset_id
FROM cell_model c
JOIN brand b ON b.id = c.brand_id
WHERE c.status = 'published' AND c.deleted_at IS NULL;

COMMENT ON VIEW v_cell_read IS '发布态型号读模型；参数为宽表结构，便于缓存为 JSON';

-- -----------------------------------------------------------------------------
-- 13. 触发器：updated_at / version / change_feed
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_cell_touch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' THEN
    NEW.version := OLD.version + 1;
  END IF;
  IF NEW.status = 'published' AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER cell_model_touch
  BEFORE INSERT OR UPDATE ON cell_model
  FOR EACH ROW EXECUTE FUNCTION trg_cell_touch();

CREATE OR REPLACE FUNCTION trg_cell_change_feed() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- 只同步「曾发布过的」型号，草稿不进客户端
  IF NEW.status = 'published'
     OR (TG_OP = 'UPDATE' AND OLD.status = 'published') THEN
    INSERT INTO change_feed (entity, entity_id, op, version, payload)
    VALUES (
      'cell',
      NEW.id,
      CASE WHEN NEW.deleted_at IS NOT NULL THEN 'delete' ELSE 'update' END::entity_op,
      NEW.version,
      to_jsonb(NEW) - 'search_keywords'
    );
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER cell_model_change_feed
  AFTER INSERT OR UPDATE ON cell_model
  FOR EACH ROW EXECUTE FUNCTION trg_cell_change_feed();

-- 参数完整度评分（简化版：核心字段各占权重）
CREATE OR REPLACE FUNCTION fn_calc_quality_score(c cell_model) RETURNS smallint
LANGUAGE sql IMMUTABLE AS $$
  SELECT ((
    (c.nominal_voltage_v IS NOT NULL)::int * 10 +
    (c.capacity_typ_mah  IS NOT NULL)::int * 15 +
    (c.diameter_mm       IS NOT NULL OR c.length_mm IS NOT NULL)::int * 15 +
    (c.height_mm         IS NOT NULL OR c.width_mm IS NOT NULL)::int * 10 +
    (c.weight_g          IS NOT NULL)::int * 10 +
    (c.max_discharge_current_a IS NOT NULL)::int * 10 +
    (c.internal_resistance_mohm IS NOT NULL)::int * 5 +
    (c.cycle_life        IS NOT NULL)::int * 10 +
    (c.temp_discharge_min_c IS NOT NULL)::int * 5 +
    (c.summary           IS NOT NULL)::int * 5 +
    (cardinality(c.certifications) > 0)::int * 5
  ))::smallint;
$$;

-- -----------------------------------------------------------------------------
-- 14. 外键补全：品牌 Logo 引用媒体资产
-- -----------------------------------------------------------------------------
ALTER TABLE brand
  ADD CONSTRAINT fk_brand_logo
  FOREIGN KEY (logo_asset_id) REFERENCES media_asset(id) ON DELETE SET NULL;

-- =============================================================================
-- 附：常用查询示例
-- -----------------------------------------------------------------------------
-- A. 列表 + 筛选（圆柱形、三元、容量 3000-5000mAh、直径 20-22mm）
-- SELECT slug, model_name, capacity_typ_mah, nominal_voltage_v
--   FROM v_cell_read
--  WHERE form_factor = 'cylindrical'
--    AND chemistry IN ('NCM','NCA')
--    AND capacity_typ_mah BETWEEN 3000 AND 5000
--    AND diameter_mm BETWEEN 20 AND 22
--  ORDER BY quality_score DESC, capacity_typ_mah DESC
--  LIMIT 20;
--
-- B. 型号模糊搜索（容错 "INR2170"）
-- SELECT model_name, similarity(model_name_norm, 'INR21700') AS sim
--   FROM cell_model
--  WHERE status = 'published' AND deleted_at IS NULL
--    AND model_name_norm % 'INR21700'
--  ORDER BY sim DESC, quality_score DESC
--  LIMIT 10;
--
-- C. 增量同步（客户端游标）
-- SELECT seq, entity, entity_id, op, payload
--   FROM change_feed
--  WHERE seq > 10240
--  ORDER BY seq
--  LIMIT 500;
-- =============================================================================
