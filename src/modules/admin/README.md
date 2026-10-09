# Admin

负责人工收录、审核发布、修订归档及 AuditLog。Phase 1 无管理页面、API route、Server Action 或通用 CRUD；匿名请求返回 404。唯一写入工具是本地开发 seed，拒绝生产和远程数据库，事务写入审计记录。

未来必须先完成可靠身份认证、服务端角色授权、输入校验与变更审计，再增加写接口。UI 隐藏或 owner_id 外键不是权限控制。
