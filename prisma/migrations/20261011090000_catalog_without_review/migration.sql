-- 发布后直接进入目录。历史状态列保留用于兼容已有内网数据库，不再参与业务逻辑。
-- 不删除历史记录或改写旧状态；只调整新行默认值，便于旧客户端迁移。
ALTER TABLE "capabilities" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"CapabilityStatus";
