# Đặc tả bài mới — PR B (16 Easy) và PR C (13 Intermediate)

Tác giả đặc tả: Claude. Người dựng JSON + verify: Antigravity. Commit file này vào PR B
tại `docs/reviews/2026-12-09-claude-sql50-problem-spec.md`.

## Luật chung cho mọi bài

- **Không chép đề LeetCode.** Giữ *dạng bài và cái bẫy*; bối cảnh, tên bảng, dữ liệu,
  câu chữ phải là của mình. Bối cảnh gợi ý: chuỗi cà phê, chi nhánh ngân hàng, cửa hàng
  điện máy, trung tâm tiếng Anh, giao hàng.
- Đúng schema JSON như các bài 037–040. `source: curated`, `track: sql50_core`.
- Đánh số tiếp: PR B = `041`–`056`, PR C = `057`–`069`.
- Skill/trap: **chỉ dùng id đã có** trong `packages/shared/src/taxonomy/`. Không thêm
  taxonomy mới. Bài nào không có trap khớp thì để trap gần nhất và ghi chú điều đó
  trong **mô tả PR** (không ghi vào bất cứ text nào người học nhìn thấy).
- **`constraintsMd` hiện công khai trên trang đề (cả khi mock test).** Chỉ ghi yêu cầu
  về *kết quả* (vd "bonus đúng 1000 bị loại", "khách không có bonus vẫn hiện, bonus =
  NULL"). **Không** ghi cách giải, tên hàm, hay cơ chế của bẫy (UNKNOWN, chia nguyên,
  fan-out…). Phần "vì sao / dùng gì" đặt trong `hints` tier 1–2 và `explanationMd`.
- **Hints khớp đúng nhãn trên UI Coach:**
  - Hint 1 · Nudge: **chỉ 1 câu hỏi gợi mở**. Không code, không tên hàm SQL, không nói
    luôn cơ chế. Vd: "What should happen to an employee who has no bonus row at all?"
  - Hint 2 · Approach: chỉ ra chỗ hay sai + kỹ thuật nên dùng (được nêu tên hàm/mệnh đề),
    chưa đưa query.
  - Hint 3 · Near-Answer: khung SQL.
- Mỗi bài: ≥ 1 test public + test ẩn phủ **mọi** trap ghi ở dưới; ≥ 2 `buggyQueries`
  (đã liệt kê sẵn, được thêm) và mỗi buggy phải trượt ≥ 1 test.
- `orderSensitive: false` trừ khi đề yêu cầu thứ tự (đã ghi rõ ở bài cần).
- Dữ liệu phải cho **cùng kết quả trên MySQL và PostgreSQL** (stage parity). Tránh so
  sánh chữ hoa/thường trong dữ liệu (MySQL collation `_ai_ci` không phân biệt, PG có).
- Verify: `pnpm verify:curriculum` → tất cả bài cũ + mới xanh cả 3 stage. Dán summary.

---

## PR B — Easy (041–056)

**041 · Long reviews (độ dài chuỗi).** `reviews(review_id, content VARCHAR)`. Trả
`review_id` của review có **hơn 30 ký tự**. Dữ liệu có tiếng Việt có dấu.
Skill `string_pattern_matching`. Bẫy chính (ký tự ≠ byte) chưa có trap id → ghi rõ
trong `constraintsMd`; gắn `empty_table` cho ca bảng rỗng.
Test ẩn: chuỗi tiếng Việt 20 ký tự nhưng > 30 byte (không được chọn); đúng 30 ký tự
(không chọn); bảng rỗng.
Buggy: MySQL `LENGTH(content) > 30` (đếm byte); `>= 30`.

**042 · Sales with product names (INNER JOIN).** `sales(sale_id, product_id, year,
quantity, price)`, `products(product_id, product_name)`. Trả `product_name, year, price`
cho **mọi dòng bán**. Skill `inner_left_join_basics`. Trap `duplicate_rows` (cùng sản
phẩm cùng năm cùng giá bán 2 lần → phải ra 2 dòng). Có sản phẩm chưa bán lần nào.
Buggy: `SELECT DISTINCT`; `products LEFT JOIN sales` (thêm dòng NULL).

**043 · Employee badge codes (LEFT JOIN giữ đủ).** `staff(id, name)`,
`badges(id, badge_code)`. Trả `badge_code, name` cho mọi nhân viên, NULL nếu chưa có
thẻ. Trap `left_join_where_trap`, `empty_table` (bảng badges rỗng → mọi badge_code NULL).
Buggy: `INNER JOIN`; `COALESCE(badge_code, 0)`.

**044 · Small or no bonus.** `employees(emp_id, name, manager_id, salary)`,
`bonuses(emp_id, bonus)`. Tên + bonus của người có bonus < 1000 **hoặc không có bonus**.
Trap `null_comparison`, `left_join_where_trap`. Test ẩn: bonus đúng 1000 (loại).
Buggy: `WHERE bonus < 1000` (mất người không có bonus); `INNER JOIN`.

**045 · Managers with ≥ 5 direct reports (self-join).** `employees(id, name, dept,
manager_id)`. Tên quản lý có ít nhất 5 cấp dưới trực tiếp. Skill `self_join_pairs`.
Trap: đúng 5 người (phải chọn); hai quản lý **trùng tên** khác id (mỗi người đếm riêng →
`duplicate_rows`); manager_id trỏ tới id không tồn tại.
Buggy: `HAVING COUNT(*) > 5`; `GROUP BY name`.

**046 · Average processing time per machine.** `machine_log(machine_id, process_id,
activity_type 'start'|'end', ts DECIMAL(10,3))`. Thời gian xử lý trung bình
(end − start) mỗi máy, ROUND 3. Skill `self_join_pairs`. Trap `join_fanout`; có
**process chưa kết thúc** (chỉ có start) → phải loại. Dùng `floatTolerance`.
Buggy: `AVG(CASE end) − AVG(CASE start)` (tính cả process dở); self-join chỉ theo
`machine_id` (fan-out).

**047 · Odd-numbered, not-boring films.** `films(id, title, description, rating)`. Phim
id lẻ và mô tả khác `'boring'` (mô tả NULL tính là không boring), **sắp xếp rating giảm
dần, id tăng dần** → `orderSensitive: true`. Trap `null_comparison`, `tie_breaking`.
Dữ liệu chỉ dùng chữ thường `'boring'`.
Buggy: `description <> 'boring'` (mất NULL); thiếu tie-break id.

**048 · Average selling price by period.** `price_periods(product_id, start_date,
end_date, price)`, `unit_sales(product_id, purchase_date, units)`. Giá bán trung bình
có trọng số theo units, ROUND 2; sản phẩm **chưa bán ra 0**. Trap `zero_count_missing`,
`date_boundary` (mua đúng ngày `end_date` tính vào kỳ đó), `division_by_zero`.
Buggy: `INNER JOIN` (mất sản phẩm 0); điều kiện `purchase_date < end_date`.

**049 · Average team experience.** `assignments(project_id, emp_id)`,
`staff(emp_id, name, years)`. Trung bình `years` mỗi project, ROUND 2. Trap
`integer_division`. Dữ liệu sao cho trung bình không nguyên.
Buggy: `SUM(years) / COUNT(*)` (PG chia nguyên); thiếu ROUND.

**050 · Event sign-up rate.** `members(user_id, name)`, `signups(event_id, user_id)`.
% thành viên đăng ký mỗi event, ROUND 2, **sắp xếp % giảm dần, event_id tăng dần** →
`orderSensitive: true`. Trap `integer_division`, `tie_breaking`.
Buggy: `COUNT(*) * 100 / (SELECT COUNT(*) …)` (PG chia nguyên); thiếu tie-break.

**051 · Search result quality.** `search_log(query_name, result, position, rating)`.
Mỗi query_name: `quality = AVG(rating / position)` và `poor_pct` = % dòng rating < 3,
cùng ROUND 2. Trap `integer_division`, `null_in_aggregates` (có dòng query_name NULL →
loại khỏi kết quả).
Buggy: `rating / position` không ép kiểu (PG); `rating <= 3`.

**052 · First delivery on time.** `deliveries(delivery_id, customer_id, order_date,
preferred_date)`. % khách mà **đơn đầu tiên** là giao ngay (order_date = preferred_date),
ROUND 2. Skill `first_last_nth_value` hoặc `correlated_subquery`. Trap `date_boundary`
(khách có đơn sau giao ngay nhưng đơn đầu không).
Buggy: tính trên mọi đơn; lấy đơn mới nhất.

**053 · Distinct subjects per teacher.** `teaching(teacher_id, subject_id, dept_id)`.
Số môn khác nhau mỗi giáo viên (cùng môn ở 2 khoa tính 1). Skill `group_by_having`.
Trap `duplicate_rows`. Buggy: `COUNT(*)`; `COUNT(DISTINCT dept_id)`.

**054 · First sales year per product.** `sales(sale_id, product_id, year, quantity,
price)`. Mọi dòng bán thuộc năm đầu tiên của từng sản phẩm (năm đầu có thể có nhiều
dòng). Trap `duplicate_rows`, `group_by_strict`.
Buggy: `GROUP BY product_id` kèm `MIN(year), quantity` (lỗi strict group by — tính là
trượt); chỉ trả 1 dòng mỗi sản phẩm.

**055 · Largest unique number.** `numbers(num)`. Số lớn nhất xuất hiện đúng 1 lần;
**trả 1 dòng NULL** nếu không có. Trap `empty_table`, `single_row_or_all_same`.
Test ẩn: mọi số đều lặp; bảng rỗng.
Buggy: trả 0 dòng thay vì NULL; `MAX(num)` không lọc lặp.

**056 · Customers who bought every product.** `purchases(customer_id, product_key)`,
`catalog(product_key)`. Khách đã mua **đủ mọi** sản phẩm trong catalog. Skill
`group_by_having`. Trap `duplicate_rows` (mua 1 món 2 lần không được tính là 2 món).
Buggy: `COUNT(product_key)` không DISTINCT; so với số cứng thay vì `(SELECT COUNT(*) FROM catalog)`.

---

## PR C — Intermediate (057–069)

**057 · Managers and their teams.** `employees(emp_id, name, reports_to, age)`. Mỗi quản
lý: số người báo cáo trực tiếp, tuổi trung bình làm tròn về số nguyên, sắp xếp theo
emp_id → `orderSensitive: true`. Trap: tuổi trung bình đúng .5 (quy tắc làm tròn phải
giống nhau trên 2 engine — Antigravity xác nhận). Buggy: `FLOOR`; đếm cả cấp dưới gián tiếp.

**058 · Primary department.** `dept_membership(emp_id, dept_id, primary_flag 'Y'|'N')`.
Người thuộc 1 khoa → khoa đó (dù flag 'N'); nhiều khoa → khoa flag 'Y'. Skill
`set_operations`. Buggy: chỉ lọc `primary_flag = 'Y'`; `GROUP BY emp_id` lấy MIN(dept_id).

**059 · Valid triangle check.** `segments(x, y, z)`. Thêm cột `is_triangle` 'Yes'/'No'.
Trap: tổng 2 cạnh **bằng** cạnh thứ 3 → No. Skill `conditional_aggregation`.
Buggy: dùng `>=`; chỉ kiểm 1 bất đẳng thức.

**060 · Price on a given date.** `price_changes(product_id, new_price, change_date)`.
Giá của mọi sản phẩm vào ngày `2026-08-16`; chưa đổi giá lần nào trước ngày đó → giá
mặc định 10. Trap `date_boundary` (đổi đúng ngày 16 tính), `zero_count_missing` (sản phẩm
chỉ đổi giá sau ngày đó vẫn phải xuất hiện với 10).
Buggy: `change_date < '2026-08-16'`; bỏ sót sản phẩm chỉ có thay đổi sau ngày đó.

**061 · Income bands.** `accounts(account_id, income)`. Đếm theo 3 nhóm 'Low' (< 20000),
'Average' (20000–50000, gồm 2 đầu), 'High' (> 50000); **nhóm 0 người vẫn hiện**.
Trap `zero_count_missing`, `date_boundary` → dùng cho biên 20000/50000 (ghi trong constraints).
Buggy: `GROUP BY CASE …` (mất nhóm 0); biên `> 20000`.

**062 · Manager left the company.** `employees(emp_id, name, manager_id, salary)`.
Nhân viên lương < 30000 mà quản lý **không còn** trong bảng. `manager_id` NULL (không có
quản lý) **không** tính. Trap `null_not_in`, `null_comparison`.
Buggy: `LEFT JOIN … WHERE m.emp_id IS NULL` không loại manager_id NULL; `NOT IN` với
subquery chứa NULL.

**063 · Swap adjacent seats.** `seats(id, student)`. Đổi chỗ từng cặp (1↔2, 3↔4…); số
lượng lẻ thì người cuối giữ nguyên. Sắp xếp theo id → `orderSensitive: true`. Trap
`single_row_or_all_same` (1 dòng; số dòng lẻ). Buggy: id lẻ luôn +1 (mất người cuối);
`LEAD` không xử lý dòng cuối.

**064 · Insurance totals 2025.** `policies(pid, tiv_2024, tiv_2025, lat, lon)`. Tổng
`tiv_2025` (ROUND 2) của hợp đồng có `tiv_2024` trùng ít nhất 1 hợp đồng khác **và** vị
trí (lat, lon) là duy nhất. Trap `duplicate_rows`. Buggy: bỏ điều kiện vị trí duy nhất;
kiểm tra lat và lon riêng lẻ.

**065 · Fix name casing.** `customers(cust_id, name)`. Chữ cái đầu hoa, phần còn lại
thường. Chỉ dữ liệu ASCII; có tên 2 từ (`'mai anh'` → `'Mai anh'`). Skill
`string_pattern_matching`. Trap `case_sensitivity`.
Buggy: PG `INITCAP(name)` (ra `'Mai Anh'`); chỉ `UPPER` ký tự đầu, không hạ phần còn lại.

**066 · Condition code search.** `patients(patient_id, name, conditions)` — mã cách nhau
bởi khoảng trắng. Bệnh nhân có mã **bắt đầu bằng** `DIAB1`. Chỉ dữ liệu chữ hoa (tránh
lệch collation). Trap: `'XDIAB100'` không được chọn; mã ở đầu chuỗi phải được chọn.
Buggy: `LIKE '%DIAB1%'`; `LIKE '% DIAB1%'` (mất mã ở đầu chuỗi).

**067 · Products sold per day (gộp chuỗi).** `daily_sales(sell_date, product)`. Mỗi ngày:
số sản phẩm khác nhau + danh sách tên khác nhau, sắp alphabet, nối bằng dấu phẩy.
MySQL `GROUP_CONCAT(DISTINCT … ORDER BY … SEPARATOR ',')`, PG
`STRING_AGG(DISTINCT …, ',' ORDER BY …)`. Trap `duplicate_rows`.
Buggy: thiếu DISTINCT; thiếu ORDER BY trong hàm gộp.

**068 · Bulk orders in February.** `products(product_id, name)`, `orders(product_id,
ordered_at DATETIME/TIMESTAMP, units)`. Sản phẩm có tổng units ≥ 100 trong tháng 2/2026.
Trap `date_boundary`: có đơn lúc `2026-02-28 15:00`. Buggy:
`BETWEEN '2026-02-01' AND '2026-02-28'` (mất buổi chiều ngày 28); `> 100`.

**069 · 7-day moving revenue (bản trung bình).** `bills(customer_id, visited_on DATE,
amount)` — mỗi ngày nhiều dòng, **không thiếu ngày**. Từ ngày thứ 7: tổng 7 ngày và
trung bình 7 ngày (ROUND 2), sắp xếp theo ngày → `orderSensitive: true`. Skill
`window_frames_rows_range`. Trap `duplicate_rows` (phải gộp theo ngày trước khi chạy
window), `window_frame_default`. Buggy: window trên dòng thô chưa gộp; frame mặc định
(cộng dồn từ đầu).

---

## Ngoài phạm vi
- Bài xoá email trùng của SQL50: app chỉ cho SELECT (`allowDml: false`) → bỏ.
- Dạng đã có trong 001–040 (Big Countries, Referee, Rising Temperature, Top 3 salaries,
  Second highest, Consecutive, Friend requests UNION ALL…) không làm lại.
