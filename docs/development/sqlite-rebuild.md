# SQLite 重建与回滚

迁移文件是 `migrations/sqlite-mvp/0001_init.sql`。它不是把 PostgreSQL 草案机械转写进去。外键指向不存在的 OPTIONAL 或 FUTURE 表时已被去掉，表的数量仍是 32。版本记在 `PRAGMA user_version = 1`，没有第 33 张迁移表。

重建：

```powershell
npm run db:reset
```

这会删除 `infrastructure/local/demo.sqlite` 及其 journal、wal、shm 文件，再执行迁移和合成种子。进行中的演示数据会一起消失。回滚就是再次执行这条命令，回到同一份种子。

不要执行交付 ZIP 里的长 SQL。
