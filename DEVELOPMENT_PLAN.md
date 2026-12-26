# 知学伴开发计划
1. Electron 主进程 desktop/ 负责 SQLite、系统权限及受限 IPC。src/ 负责 React 界面和档案管理。采用 node:sqlite 避免各平台重复编译原生驱动。
2. 按学生 ID 检索、导入、摘要、记忆确认、回复、风格。
3. 日程与工作台、课时事务、续费和提醒。
4. 浮窗、文件和本地 OCR、全局查询与报表。
5. 隐私、备份、平台适配、tests/ 验收和发布。
每阶段记录进展，独立 demo 数据库。密钥只经系统加密后保存。
## Level 2
native 负责单窗口接口，desktop/wechat.cjs 约束一次性窗口授权，desktop/assist.cjs 实现匹配及建议归档，src/WeChat.tsx 负责逐步核对和人工确认。仅允许人工发送。
