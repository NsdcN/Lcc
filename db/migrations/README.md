# 迁移目录约定

- 初始化 schema 由 `db/schema.sql` 承担，迁移运行器会把它登记为 `0001_init`。
- 后续变更按顺序新增文件：`0002_add_pack_table.sql`、`0003_xxx.sql` …
- 每个文件必须**幂等可重放**（用 `IF NOT EXISTS`），并附带回滚说明注释。
- 只允许向前兼容的变更：先加列 → 双写 → 再删列（见架构文档 §9.3）。
- 执行：`npm run db:init`；重置（仅开发环境）：`npm run db:reset`
