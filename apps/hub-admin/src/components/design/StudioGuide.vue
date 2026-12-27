<script setup lang="ts">
const visible = defineModel<boolean>({ required: true });
const choices = [
  ['不挂载', '自由问答', '使用本机已安装、已启用且允许调用的能力。不会自动绑定角色或团队。'],
  [
    '角色',
    '选谁来做',
    '组合 Skill、MCP、Plugin、Agent、Hook 等。必需和推荐默认解析，可选按需使用，禁用优先。',
  ],
  [
    '场景',
    '规定怎么做',
    '一个角色按顺序交付。点连线的 ＋ 插入，拖动换序，可从已发布场景复用步骤。点起点设置启动技能，点终点设置规则、交付物和验收人。',
  ],
  [
    '研发实践',
    '在场景里定制',
    '点「配置研发实践」选择 SDD、TDD 或 AIDD。启用验收要求后，可插入标准步骤、指定实现位置、绑定角色已授权的技能，再应用到画布。可拖动、删除和撤销。删除步骤不会关闭验收要求。',
  ],
  [
    '团队',
    '明确怎么交接',
    '把已发布的场景连接起来。上游全部批准后才能进入下游，无依赖的分支可并行工作。',
  ],
];
</script>
<template>
  <el-dialog
    v-model="visible"
    title="一次配置，按任务选择"
    class="ds-dialog"
    width="min(720px,94vw)"
    append-to-body
  >
    <p class="fine">
      按会话的实际需要选择一种方式。下面说明各选项的含义，具体挂载由内网桌面端完成。
    </p>
    <div v-for="[key, hint, detail] in choices" :key="key" class="choice">
      <b>{{ key }}</b>
      <div>
        <strong>{{ hint }}</strong>
        <p>{{ detail }}</p>
      </div>
    </div>
    <div class="proof">
      <b>从一条订单撤回需求开始</b>
      <p>
        产品角色用 OpenSpec
        明确允许撤回的状态。团队把这个场景分别连到前端和后端，再将两个分支都连到验收。后端场景单独设置
        TDD 和工程检查。
      </p>
      <p>
        用“演练与 AI
        规划”模拟产品验收，检查两支任务是否同时解锁。模型可按目标细化步骤，按反馈调整剩余工作。采纳后仍须预检和发布。
      </p>
    </div>
    <p class="fine">
      保存草稿仅供继续编辑。请依次发布角色、场景、团队。已发布的团队保留原场景版本，更新后需要逐层复核。选择方案不等于授予设备权限。
    </p>
  </el-dialog>
</template>
<style scoped>
.choice {
  padding: 14px 0;
  border-bottom: 1px solid var(--ds-border);
  display: grid;
  grid-template-columns: 78px 1fr;
  gap: 12px;
  line-height: 1.7;
}
.choice b {
  color: var(--ds-forest);
  background: var(--ds-wash);
  border-radius: 9px;
  text-align: center;
  align-self: start;
  padding: 6px;
}
.choice p {
  margin: 2px 0 0;
  color: var(--ds-sub);
  font-size: 13px;
}
</style>
