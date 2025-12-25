# 发布前检查清单

## ✅ 必填项

### 1. package.json 信息
- [ ] `author` - 填写作者信息（格式：`"Your Name <your.email@example.com>"`）- 可选
- [x] `repository.url` - ✅ 已填写：`"https://github.com/frontzhm/webpage2pdf.git"`
- [x] `bugs.url` - ✅ 已填写：`"https://github.com/frontzhm/webpage2pdf/issues"`
- [x] `homepage` - ✅ 已填写：`"https://github.com/frontzhm/webpage2pdf#readme"`

### 2. 文件检查
- [x] LICENSE 文件已创建
- [x] README.md 完整且无死链接
- [x] .gitignore 配置正确
- [x] .npmignore 配置正确
- [x] package.json 的 `files` 字段包含 LICENSE

### 3. 测试
- [ ] 运行 `pnpm test` 确保所有测试通过
- [ ] 运行 `pnpm test:coverage` 检查测试覆盖率
- [ ] 手动测试 CLI：`pnpm test:cli`

### 4. 代码质量
- [x] 移除重复的 `fs` require（index.js）
- [x] 修复 CLI 输出路径逻辑
- [x] 清理测试输出文件

### 5. 发布准备
- [ ] 确认版本号（当前：1.0.0）
- [ ] 运行 `pnpm pack --dry-run` 检查发布内容
- [ ] 确认 npm 账号已登录：`npm whoami`
- [ ] 确认包名可用：`npm search webpage2pdf`

## 📝 发布命令

```bash
# 1. 登录 npm（如果未登录）
npm login

# 2. 检查发布内容
pnpm pack --dry-run

# 3. 发布
pnpm publish

# 4. 验证
npm install -g webpage2pdf
webpage2pdf --version
```

## 🔗 GitHub 发布

1. 创建仓库（如果还没有）
2. 初始化 Git（如果还没有）
3. 添加远程仓库
4. 提交并推送代码
5. 创建 Release Tag

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/frontzhm/webpage2pdf.git
git push -u origin main
git tag v1.0.0
git push origin v1.0.0
```

