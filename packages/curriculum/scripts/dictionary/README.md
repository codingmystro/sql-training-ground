# Dictionary example runner

Every example in `packages/curriculum/dictionary/*.md` that sits under a `<!-- run -->` line is run on the
real MySQL 8 and PostgreSQL 16 containers, and the real output is written under it between
`<!-- out -->` and `<!-- /out -->`. Never type those outputs by hand.

Directives (the line right before a ```` ```sql ```` fence):

- `<!-- run -->`: run on both, show one table if they agree, two if they differ
- `<!-- run: mysql -->`: MySQL only
- `<!-- run: pg -->`: PostgreSQL only

The examples use their own small database, `dict_demo`, in both containers. It is separate from the
problem sandboxes. Create (or reset) it, then run the examples:

```bash
docker exec stg-mysql8 mysql -uroot -pstg_root_pass -e "DROP DATABASE IF EXISTS dict_demo; CREATE DATABASE dict_demo"
docker exec -i stg-mysql8 mysql -uroot -pstg_root_pass dict_demo < packages/curriculum/scripts/dictionary/setup-mysql.sql
docker exec stg-postgres16 psql -U postgres -c "DROP DATABASE IF EXISTS dict_demo" -c "CREATE DATABASE dict_demo"
docker exec -i stg-postgres16 psql -q -U postgres -d dict_demo < packages/curriculum/scripts/dictionary/setup-pg.sql
python3 packages/curriculum/scripts/dictionary/run_examples.py packages/curriculum/dictionary
```

`apps/api/src/dictionary/store.test.ts` checks that every `run` has an `out` and every `[[link]]` resolves.

`to_obsidian.py` copies the entries into an Obsidian folder that uses the "SQL Functions" base (see the script header).
