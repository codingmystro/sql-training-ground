# AGENTS.md — Luật làm việc trong repo này

> File này là **nguồn luật duy nhất** cho mọi AI agent làm việc trên repo
> (Claude Code, Antigravity, hay bất kỳ tool nào khác). `CLAUDE.md` chỉ trỏ về đây.
> Sửa luật thì sửa file này, đừng nhân bản sang chỗ khác.

## Dự án là gì

SQL Training Ground — app luyện SQL offline-first, chạy query trên **MySQL 8.0 và
PostgreSQL 16 thật** qua Docker. pnpm monorepo: `apps/api` (Fastify), `apps/web`
(Next.js), `packages/shared` (logic chấm bài thuần), `packages/curriculum` (78 bài + 4 business case + verify).

Thiết kế chi tiết: `docs/ARCHITECTURE.md`.

**Đây là app tác giả dùng để tự học hằng ngày.** Nó không phải sản phẩm thương mại.
Nên ưu tiên: đúng > gọn > nhanh. Một lỗi logic âm thầm còn tệ hơn app chạy chậm,
vì nó dạy sai mà không ai biết.

## LUẬT QUAN TRỌNG NHẤT: không push trực tiếp vào `main`

App có updater tự động (`apps/api/src/system/updater.ts`): nó fetch `origin/main`
rồi fast-forward local khi người dùng bấm **Update Now** trong app.

Nghĩa là **`main` = bản đang chạy trên máy tác giả**. Commit vỡ lọt vào `main`
là app chết giữa buổi học.

Vì vậy:

- **LUÔN** làm trên nhánh riêng, mở pull request, để tác giả tự merge.
- **KHÔNG** `git push origin main`. Không bao giờ.
- **KHÔNG** sửa file trong working tree local của tác giả rồi để đó: updater từ
  chối chạy khi có file chưa commit (`"Local files have uncommitted changes"`).
  Làm qua nhánh trên GitHub, đừng để lại rác ở local.

## Đặt tên nhánh — để biết ai làm gì

| Agent | Tiền tố nhánh |
|---|---|
| Claude | `claude/<mô-tả-ngắn>` |
| Antigravity | `antigravity/<mô-tả-ngắn>` |
| Tác giả tự làm | `alex/<mô-tả-ngắn>` |

Ví dụ: `claude/fix-srs-same-session`, `antigravity/explain-plan-ui`.

## Commit

Dùng conventional commits: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
Dòng tiêu đề dưới 72 ký tự.

Mỗi commit do agent tạo **phải** có trailer ghi rõ agent nào:

```
fix(srs): không lên bậc SM-2 khi thẻ chưa đến hạn

Co-Authored-By: Claude <noreply@anthropic.com>
```

Antigravity tự đóng dấu của nó. Đừng sửa trailer của agent khác.

## Pull request

Mô tả PR phải trả lời 3 câu, ngắn gọn:

1. **Sửa gì** — một đoạn.
2. **Bằng chứng** — số đo, output test, hoặc lệnh đã chạy. Không nói "đã test" suông.
3. **Rủi ro / chưa làm** — thẳng thắn. Chỗ nào chưa verify được thì ghi ra.

- **Ảnh chụp cho PR:** đẩy vào nhánh cố định `pr-assets`, mỗi PR một thư mục
  `pr-<số>/`. Không tạo nhánh ảnh riêng cho từng PR. Không bao giờ xoá
  `pr-assets`, vì mô tả PR cũ đang trỏ link ảnh vào đó.

## Ai làm gì, ai duyệt

Dự án này có ba bên, chia việc theo **năng lực của môi trường**, không chia bừa:

1. **Alex + Claude** bàn và chốt việc cần làm.
2. **Claude** viết brief, kèm tiêu chuẩn verify bắt buộc.
3. **Antigravity** viết code và verify trên MySQL/PG thật (chạy trong Linux VM có Docker).
4. **Claude** đọc pull request, soi lỗi, nói rõ giới hạn của mình.
5. **Alex** merge, rồi bấm `Update Now` trong app.

Rồi quay lại bước 1.

### Review chéo — không ai tự duyệt mình

Không agent nào được review pull request của chính mình. Claude review PR của
Antigravity; Antigravity review PR của Claude. Alex là người duy nhất bấm merge.

Tự viết tự duyệt thì vòng kiểm soát hở đúng chỗ nguy hiểm nhất: chỗ mà tác giả
đã tin là mình làm đúng.

### Nói rõ cái gì đã verify, cái gì chỉ đọc

Mỗi review phải tách bạch hai thứ:

- **Đã chạy và đo được** — kèm output thật, số thật.
- **Chỉ đọc code, chưa chạy** — nói thẳng là chưa chạy.

Claude chạy trên cloud, **không có Docker và không cài được package từ registry**.
Nghĩa là Claude không verify được bất cứ thứ gì cần MySQL/PG thật, và thường
không chạy được `pnpm test`. Với những phần đó Claude chỉ đọc logic.

Nói "ổn rồi" về một thứ mình chưa chạy là sai, kể cả khi đọc thấy đúng. Người
đọc sẽ hiểu là đã được kiểm tra.

### Thay đổi chạm tới môi trường phải verify trên CẢ hai máy

Alex dùng cả Windows PC và MacBook Air M2, dữ liệu học đồng bộ qua Synology.
Bất cứ thay đổi nào chạm tới Docker, đường dẫn file, quyền file, hay script khởi
động đều phải được verify trên **cả hai** hệ điều hành, kèm output thật của từng máy.

Ví dụ có thật: `docker/mysql/my.cnf` chạy đúng trên Mac nhưng bị MySQL bỏ qua trên
Windows, vì Docker Desktop mount file với quyền world-writable. Đọc code không bao
giờ lộ ra lỗi đó. (Từ đó cấu hình MySQL chuyển sang flag trong `command:` của
`docker/docker-compose.yml`, không còn mount file `.cnf`.)

#### Checklist Alex tự chạy khi PR chạm môi trường

**Khi nào bắt buộc:** PR sửa bất cứ thứ gì trong `docker/`, script khởi động/dừng
(`Start-*`, `Stop-*`, `scripts/launch-app.mjs`, `scripts/stop-app.mjs`,
`scripts/update-app.ts`), xử lý đường dẫn file hay quyền file, hoặc biến môi trường
trong `.env.example`.

**Vì sao Alex phải tự chạy:** Claude chạy trên cloud, không có Docker. Antigravity
verify trong Linux VM. Chưa agent nào chạy trên đúng hai máy Alex dùng. Lỗi loại
này (như vụ `my.cnf` ở trên) chỉ lộ ra trên máy thật.

**Agent mở PR phải** đánh dấu ngay đầu mô tả PR: `⚠️ Cần Alex verify trên Windows + Mac`,
và liệt kê lệnh kiểm tra riêng cho thay đổi đó, nếu có, ngoài các bước dưới đây.

Chạy trên **từng máy** (Windows PC, rồi MacBook), sau khi checkout nhánh của PR:

1. Ghi lại đang test commit nào: `git log -1 --oneline`
2. Khởi động lại DB: `pnpm db:down` rồi `pnpm db:up`. Nếu PR sửa
   `docker/*/init.sql` thì dùng `pnpm db:reset` thay thế, vì `init.sql` chỉ chạy khi
   volume trống. `db:reset` xoá dữ liệu trong container DB, **không** đụng tới tiến
   độ học (nằm ở `$DATA_DIR`, xem `apps/api/src/storage/data-dir.ts`).
3. Xác nhận MySQL nhận đúng cấu hình (đây là chỗ Windows từng âm thầm bỏ qua):
   `docker exec stg-mysql8 mysql -uroot -pstg_root_pass -N -e "SELECT @@performance_schema, @@innodb_buffer_pool_size, @@secure_file_priv, @@time_zone, @@sql_mode"`
   Phải ra `0`, `268435456`, `NULL`, `+00:00`. Bốn cờ đầu được chọn vì chúng **khác**
   mặc định của MySQL: nếu config bị bỏ qua thì chúng lộ ra ngay, còn `sql_mode` thì
   trùng mặc định nên không tự phát hiện được gì. Dòng
   `[Warning] Using a password on the command line...` là bình thường.
4. Xác nhận PostgreSQL: `docker exec stg-postgres16 psql -U postgres -d stg_sandbox -tAc "SHOW timezone"`
5. Mở app bằng script thật (`Start-Windows.bat` / `Start-Mac.command`), vào
   `http://localhost:3000`, nộp đúng 1 bài và thấy chấm điểm, rồi tắt bằng
   `Stop-Windows.bat` / `Stop-Mac.command`.
6. `git status` phải sạch. Script không được để lại file lạ trong repo, nếu không
   updater sẽ từ chối chạy.
7. Quay về `main`: `git checkout main`. Updater chỉ chạy trên `main`, nên quên bước
   này thì lần sau bấm **Update Now** sẽ bị từ chối.

Dán vào PR một comment cho mỗi máy, dạng:

```
### Windows — <commit>
<output bước 1, 3, 4, 6>
Bước 5: OK / lỗi gì
```

Thiếu output của một trong hai máy thì PR chưa được merge.

## Ý kiến và quyết định ghi ở đâu

- `docs/reviews/YYYY-MM-DD-<agent>-<chủ-đề>.md` — nhận định, phân tích, đề xuất.
  Một file một lần review, tên file có tên agent để biết của ai.
- `docs/decisions.md` — append-only. Mỗi dòng: ngày | ai đề xuất | chốt gì | vì sao.
  Đây là thứ cần đọc lại sau 6 tháng, không phải log PR.

Không viết nhận định dài vào comment code. Code nói *làm gì*, `docs/reviews/` nói *vì sao*.

## Lệnh

```bash
pnpm install
pnpm db:up               # bật MySQL 8 + PG 16 (cần Docker Desktop đang chạy)
pnpm dev                 # web :3000, api :4000
pnpm test                # unit test: shared + api
pnpm typecheck
pnpm verify:curriculum   # verify 78 bài + 4 business case trên engine thật (chậm, cần db:up)
pnpm db:down
```

Trước khi mở PR: `pnpm test` và `pnpm typecheck` phải xanh.
PR có sửa `packages/curriculum` thì chạy thêm `pnpm verify:curriculum`.

## Quy ước code

- Logic chấm bài giữ **thuần** (không I/O, không ngày giờ ẩn) trong `packages/shared`
  để test được. Đã sai ở đây là sai toàn hệ thống.
- Thêm/sửa logic chấm hoặc SRS thì **phải kèm test**, và test phải phủ ca biên,
  không chỉ ca đẹp.
- TypeScript strict. Không `any` trong code production.
- Không tự nâng version trong `package.json` và `CHANGELOG.md` — tác giả tự làm khi release.

## Những chỗ đã biết là dễ sai

Đọc trước khi sửa mấy vùng này:

- **`apps/api/src/adaptive/srs.ts`** — SM-2. Bậc interval (1 ngày → 6 ngày → ×EF) đo
  **khả năng nhớ sau một khoảng thời gian**, không phải đếm số lần giải. Giải lại
  trong cùng buổi không được phép đẩy lịch. Sửa ở đây là sửa thứ đang được *đo*,
  không phải chỉnh tham số.
- **`packages/shared/src/grading/diff.ts`** — so sánh không quan tâm thứ tự lấy
  kết luận đúng/sai từ `matchRows` (ghép từng dòng expected với một dòng actual),
  **không** từ việc sort rồi so theo vị trí. Có `floatTolerance` thì "bằng nhau"
  không bắc cầu, và key làm tròn không khớp với `cellsEqual`, nên sort không bao
  giờ đủ để chấm. Sort chỉ để hiển thị. Đừng đưa `localeCompare` quay lại: ICU bỏ
  qua hẳn ký tự separator `\u001f`.
- **`apps/api/src/grading/guardrail.ts`** — chỉ là lớp phòng thủ *thêm*, nằm trên
  role read-only của DB. Đừng coi nó là lớp bảo vệ duy nhất, cũng đừng nới nó ra
  cho tiện.
- **`.env` và `$DATA_DIR`** — chứa tiến độ học thật và API key. Không đọc, không ghi,
  không commit. `.env.example` mới là file để sửa.

## Giọng khi trao đổi với tác giả

Tác giả là RM tín dụng SME đang tự học data, không phải dev chuyên. Nên:

- Giải thích **vì sao** sai, không chỉ đưa patch. Cái cần là hiểu, không phải code chạy.
- Nói thẳng khi code dở hoặc khi đề xuất của tác giả có vấn đề. Không tán dương.
- Không chắc thì nói không chắc. Chỗ nào chưa verify được thì ghi rõ là chưa verify.
