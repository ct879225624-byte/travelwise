# TravelWise GitHub 私有仓库接入准备

检查日期：2026-10-26（Asia/Hong_Kong）。  
分支：codex/v1.1-c-personal-opportunities。  
HEAD：b227dac2da726f7430368425ca8caa52e5ff4864。

## 1. 当前结论

本地保全、忽略规则、秘密/隐私扫描、固定提交恢复及 security worktree 对比已执行。未发现确认的真实密钥、Token、Cookie、私钥或生产连接串进入扫描范围。

**首次上传保持 HOLD：原历史包含提交作者身份、本机路径、运维拓扑说明、数据库名称及核对指纹，需要 Owner 决定保留范围。忽略规则不能清除历史。**

空私有仓库可以在单独授权后创建；这不等于已批准上传当前历史。本轮未创建远端、添加 remote、暂存、提交、推送、移动原分支、合并、删除或改写历史，未连接生产或数据库，未运行应用/业务测试。

本轮仅修改 .gitignore，新增本文。所有既有文件保留；四份运维原件只是被忽略，没有删除或移动。

| 项目 | 状态 |
| --- | --- |
| 本地保全、固定 V1.1-C 恢复、忽略规则检查 | VERIFIED |
| 秘密扫描 | NO_CONFIRMED_SECRET；两处工具告警已归类 |
| 历史隐私与上传清单 | OWNER_DECISION_REQUIRED |
| 首次推送 | HOLD |
| Git remote / Muse 权限 | NOT_CONFIGURED |

## 2. 已执行的本地保全

项目之外的专用保全目录关闭了 Windows ACL 继承，仅当前用户和 SYSTEM 可读写；具体路径在本地交付中提供，不作为云端依赖。

已保存并逐文件验证 10,521 个文件、490,701,919 字节，包括：

- 主工作区、独立 security worktree 的文件快照、原始未提交文档、被忽略的环境文件和现有测试/运维证据。
- Git 公共目录中的对象、refs、reflog、索引及 worktree 元数据。
- 全 refs Git bundle，另保存两个工作区的 HEAD、状态、分支引用、二进制工作区/索引 patch 和逐文件 SHA-256 清单。

保全期间文件哈希与 HEAD/refs/status 没有变化。security worktree 开始时干净。

只排除了可重建的 node_modules、.next、npm/Playwright 下载缓存及主工作区 PostgreSQL 安装器缓存；.git 单独在公共目录保全，排除清单另存。这是文件与 Git 恢复点，**不是新的数据库逻辑备份**，未连接数据库，也不声称数据库文件复制具备事务一致性。

恢复应在新目录从 bundle 重建，再按对应 SHA 应用 patch、恢复未跟踪文件；环境文件另行安全处理。旧 .git/worktree 元数据不得直接覆盖现有仓库或沿用旧绝对路径。保全目录、bundle、环境文件和原始 OCR/扫描资料禁止上传 GitHub 或整体搬到 Muse。

## 3. .gitignore 改动与实际验证

在原有规则上补充私钥/证书容器、SSH 私钥、pgpass、秘密目录、数据库备份/压缩 SQL/SQLite、浏览器会话/Cookie/HAR、Codex 本地认证与会话日志、私有运维笔记及其他构建日志。

四份未跟踪的 Phase 6B 运维文件按精确路径忽略，没有笼统排除 docs/operations。也没有笼统忽略全部 SQL、JSON 或图片。

本轮核验秘密、会话、备份、缓存路径会被排除；两个环境模板、源码、package-lock、0008 SQL、0008 Schema 快照及 C 验收文档仍可跟踪。没有已跟踪文件被新规则意外匹配，.gitignore 的差异空白检查通过。

没有执行 git rm --cached；已跟踪文件和历史不会因新规则而消失。

## 4. 本轮扫描结果与局限

### 秘密扫描

Gitleaks v8.30.1 来自官方发布，下载后核对官方 checksums；仅放在项目外，没有新增项目依赖。

| 检查 | 实际结果 |
| --- | --- |
| Gitleaks 全 refs/reflog 历史 | 0 findings，正常结束。 |
| 两个工作区跟踪文件及未忽略候选文件 | 2 findings，均为研究源码 SHA-256。 |
| 全部可枚举 Git 对象补充扫描 | 678 个 blob、522 个 tree、20 个 commit；blob/commit/tag 另做秘密模式检查，包含分支/reflog 外可枚举对象。 |
| 本地凭据精确比对 | 4 个不同值只在内存比较，无命中，没有输出值。 |
| 历史敏感文件名 | 未发现实际环境文件、私钥、数据库 dump/SQLite 或会话文件进入扫描历史。 |
| 补充凭据 URL 告警 | 10 个历史对象、5 个当前文件，全部核实为模板或测试夹具，无未分类项。 |

两处 Gitleaks 告警位于 docs/v1.1-b-ai-access-evidence-2026-10-25.json 第 20/21 行，属于 sourceSnapshotSha256。两个值均为 64 位十六进制，并与本地保留的研究源码 SHA-256 一致，确认不是 OAuth 凭据。未添加全局扫描忽略或关闭规则，原始工具告警与归类证据均保留。

结论是“既定范围内没有发现真实秘密”，不是绝对无泄露证明。没有用任何疑似凭据在线验证。

### 隐私及历史截图

全历史文本、两个工作区检查了邮箱/作者、本机路径、网络地址、服务拓扑及数据摘要。测试邮箱和测试地址不视为真实隐私泄露。

本轮另对 150 个不同 PNG/JPEG 历史对象做 Windows 离线 OCR：150 成功、0 失败，识别 343,026 字符；补充秘密/隐私模式及已知本地秘密、提交作者邮箱比对无命中。OCR 全文只在受限目录。

既有验收资料说明截图使用 DEMO/E2E 合成记录；OCR 仍不能证明所有姓名、数字或非文字视觉元素都无隐私。

**已确认需 Owner 决定的历史信息：**

- Git 提交作者身份。
- 历史进度/说明中的本机用户路径。
- 运维文档中的服务、目录、数据库拓扑。
- Phase 6A 恢复/数据保全 JSON 中的表计数与数据库核对指纹。
- security 分支发布记录中的实际生产信息。

最新文件脱敏也不会移除旧提交内容。若接受原历史进入指定私有库，应明确确认；若不接受，需另定脱敏导入方案。本轮未改写历史，也不自动选择方案。

## 5. 未提交文件逐项归类

下表是建议，不是已批准暂存清单。

| 文件/变更 | 建议及当前处理 |
| --- | --- |
| .gitignore | 适合跟踪；本轮修改，未暂存。 |
| GITHUB_UPLOAD_READINESS.md | 适合跟踪的非敏感交接摘要；本轮新增，未暂存。 |
| PROJECT_STATUS_FOR_REVIEW.md | 可供审阅和跟踪；是否泛化本机证据路径后提交待 Owner 决定，原件保留。 |
| docs/v1.1-b-gate.md 补充 | 适合跟踪，明确真模型仍 BLOCKED；原有修改保留。 |
| docs/v1.1-b-ai-access-research-2026-10-25.md | 适合跟踪的研究资料；不构成付费/调用授权，原件保留。 |
| docs/v1.1-b-ai-access-evidence-2026-10-25.json | 适合跟踪；两处源码哈希误报已核实，未改哈希躲扫描。 |
| docs/research/v1.1-b-api-costs.py | 适合跟踪的离线复算资料；原件保留，未发模型请求。 |
| CLOUD_HANDOFF.md | 建议原件本地保全，另做泛化本机路径及运维细节的云端副本；保留方式待决定。 |
| PROJECT_STATUS.md 的原有修改 | 有恢复价值，建议核查路径及独立 worktree 引用后决定；原始修改和受限 patch 保留，不能用 ignore 隐藏。 |
| docs/operations/phase-6b-infrastructure.md | 默认本地受限保留，需共享时另做脱敏摘要；已精确忽略，未删除。 |
| docs/operations/phase-6b-production-release.md | 同上。 |
| docs/operations/phase-6b-release-final-preflight.md | 同上。 |
| docs/operations/phase-6b-vps-audit.md | 同上。 |
| security 发布记录、原始扫描/备份/OCR | 本地独立受限保留，不自动进入云开发库；security worktree 未修改。 |

此外，已跟踪的 docs/operations/phase6a-restore-evidence.json、phase6a-development-preservation.json、phase6a-content-repair-evidence.json 和历史运维说明需单独确认是否接受随原历史保留。不是新增 ignore 就能解决。

## 6. 固定版本恢复与安全分支差异

已在项目外从 bundle 实际恢复 5 个本地分支、20 个可达提交，并执行 Git 完整性检查。

固定 b227dac2da726f7430368425ca8caa52e5ff4864 导出后逐文件与 Git blob 比较：311 个文件一致；9 份迁移及 journal 对应；package 的依赖/开发依赖与 lock 根条目一致；C 的首页、记录页、机会/提醒、A/B 模块和 C 架构/验收文档齐全，无大小写路径冲突。

这是源码恢复验证，未重跑 npm 安装、构建、业务或数据库测试。固定 SHA 不含尚未提交的本轮准备及其他补充资料；审核提交后必须重新记录最终 cloud-base SHA。

security worktree HEAD 为 44c86f06d895c3fbbd74eea54a9a6e34f3873934。以 f2c85d1 为共同发布基线核对：

- 安全分支没有额外 src/drizzle 业务或 Schema 修改。
- Next/eslint-config-next 16.4.3、Zod 4.6.7 已由开发线 47f1f2c 吸收；两个分支 package-lock 完全一致。
- 尚未吸收的图片编解码/优化脚本、独立 standalone Playwright 配置及安全补丁 E2E 属于验收辅助，不是新的应用修复。
- 开发线已有生产模式 E2E 启动能力，环境开关和开发变量处理不同，不能覆盖复制。
- 发布记录包含实际生产信息，单独受控保留。

未发现必须另行合入的应用代码安全修复。未 merge/cherry-pick；额外验收工具是否迁入，留给后续明确任务。

## 7. main、任务分支及 Muse 最小权限

云端 main 应指向审核后的最新 cloud-base，不能从本地落后的 main 推断最新状态。本轮不移动本地分支。

- main：仅 Owner 的受控发布步骤更新。
- codex/cloud-base-20261026：首次批准基线。
- codex/<task-id>：Muse 每轮从批准 SHA 建立任务分支，回传后停止，不自动扩需求或合并。

私有仓库分支保护依赖套餐，当前未核验 Owner 套餐。[GitHub 官方说明](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)

支持时对 main 禁止 force push/删除、要求 PR 并限制绕过；有独立审核账号时可要求审批，只有一个 Owner 时不设无法完成的自审要求。当前无 CI，不先要求不存在的检查。

首轮推荐单仓库**只读 deploy key**；或者只选择该仓库、Contents: Read-only、有期限的 fine-grained PAT。Deploy key 默认只读且仅对应一个仓库，但没有自动到期；PAT 应设置明确期限。[Deploy key 文档](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)、[PAT 文档](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)

Muse 只读克隆，允许在自己的 checkout 开发、验证、形成当地提交/patch；由 Owner 独立步骤审阅并发布指定分支。不能把 Contents 写权限当作仅可写 codex/*。套餐不支持强制保护时，只读凭据仍能实际阻止 Muse 推 main。

不复制 Owner 宽范围 GitHub 凭据、生产 SSH/数据库配置或本机 CLI 凭据。开发身份不等于应用 AI 授权。Muse 不接触生产，默认无应用 AI Key；每轮回传 SHA、差异、退出码、跳过项和风险即停止。

## 8. 创建私有仓库与首次推送步骤（本轮未执行）

### 8.1 先批准历史及文件清单

Owner 明确第 4/5 节决策后，给出逐文件暂存清单。只对批准文件 git add，检查暂存差异、文件归属及空白，再扫描；不使用 git add .、git add -A、git commit -a。

无未分类告警后，再单独授权创建本地准备提交，审核完整 SHA。若发现真实秘密，停止上传并先确定轮换和历史处理；不得靠 ignore 继续。

以下 PowerShell 命令须在上述完成、获得对应授权后执行，禁止原样使用占位符：

~~~powershell
$repoSlug = '<OWNER>/<REPOSITORY>'
$approvedSha = '<APPROVED_FULL_40_CHARACTER_COMMIT_SHA>'
$cloudBranch = 'codex/cloud-base-20261026'

if ($repoSlug -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
    throw '先确认 owner/repository。'
}
if ($approvedSha -notmatch '^[0-9a-f]{40}$') {
    throw '先填写批准的完整 SHA。'
}
git cat-file -e "${approvedSha}^{commit}"
if ($LASTEXITCODE -ne 0) { throw '批准提交不存在。' }
git merge-base --is-ancestor b227dac2da726f7430368425ca8caa52e5ff4864 $approvedSha
if ($LASTEXITCODE -ne 0) { throw '停止：缺少已审阅的 V1.1-C 基线。' }
git branch $cloudBranch $approvedSha
if ($LASTEXITCODE -ne 0) { throw '停止：先核查已有分支，不强制覆盖。' }
~~~

再对 approvedSha 做隔离导出、必要文件/迁移核对及完整可达历史扫描。原 security 分支和其他 refs 不属于首次上传范围。

### 8.2 创建空私有库与添加 origin

Owner 通过正常渠道确认已登录正确账号及仓库名未占用后：

~~~powershell
gh repo create $repoSlug --private
if ($LASTEXITCODE -ne 0) { throw '停止：创建失败，不自动换名或复用仓库。' }
gh repo view $repoSlug --json nameWithOwner,isPrivate,url
if ($LASTEXITCODE -ne 0) { throw '停止：无法核验目标。' }
~~~

人工确认身份正确、isPrivate=true、仓库为空，才继续：

~~~powershell
git remote add origin "https://github.com/${repoSlug}.git"
if ($LASTEXITCODE -ne 0) { throw '停止：不覆盖已有 remote。' }
git ls-remote --heads --tags origin
if ($LASTEXITCODE -ne 0) { throw '停止：无法核验远端。' }
~~~

不初始化远端 README/license/.gitignore，不使用 --push；远端非空或身份不符即停止。参数依据 [GitHub CLI 创建仓库文档](https://cli.github.com/manual/gh_repo_create)。

### 8.3 只推批准的两个引用

再次确认隐私批准、目标为空且 SHA 正确，先 dry-run：

~~~powershell
git -c push.followTags=false push --dry-run origin "${approvedSha}:refs/heads/main" "refs/heads/${cloudBranch}:refs/heads/${cloudBranch}"
if ($LASTEXITCODE -ne 0) { throw '停止：dry-run 失败。' }
~~~

检查引用后，仅在首次推送获得明确授权时执行：

~~~powershell
git -c push.followTags=false push --atomic origin "${approvedSha}:refs/heads/main" "refs/heads/${cloudBranch}:refs/heads/${cloudBranch}"
if ($LASTEXITCODE -ne 0) { throw '停止：先读远端实际引用，不自动强推。' }
gh repo edit $repoSlug --default-branch main
if ($LASTEXITCODE -ne 0) { throw '停止：核对默认分支设置。' }
git ls-remote --heads origin refs/heads/main "refs/heads/${cloudBranch}"
~~~

两个远端引用须都等于 approvedSha。不会移动本地旧 main，不自动推安全分支、tag、checkpoint 或其他 refs。**禁止 --mirror、--all、--tags、--force，禁止上传 bundle/工作区整包。**

dry-run 不替代秘密/隐私审核；即使只推两个引用，全部可达祖先提交仍会上传。之后配置并验证保护/只读权限，再由 Muse 在实际环境重建验收。

## 9. 仍须明确决定和授权

1. 是否接受作者身份、本机路径及数据库/运维摘要随原历史进入指定私有库；不接受则另定脱敏导入方案。
2. 四份 Phase 6B 原件是否只保留本地；CLOUD_HANDOFF、PROJECT_STATUS、现状总结及历史证据采用何种共享方式。
3. 逐文件暂存及本地准备提交范围、最终批准 SHA。
4. GitHub owner/repository、私有可见性、创建仓库及添加 origin。
5. 首次仅推 main 与指定 cloud-base 的明确授权，不默认包含其他分支。
6. 套餐对应的保护或只读替代方案，以及 Muse 单仓库最小凭据的配置授权。

上述决策前，FIRST_PUSH 继续 HOLD。没有因未发现真实密钥而自动放行历史隐私。

