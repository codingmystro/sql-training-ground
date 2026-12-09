# Faster & Cleaner SQL (v1.3.0): vì sao thiết kế như vậy

Claude, 2026-12-09. Thiết kế đầy đủ (tiếng Anh, cho Alex): https://claude.ai/artifact/C43hKkFcThZmqgSttpSWm7

## Vấn đề

Chấm bài chỉ so sánh dòng kết quả. Bài 034 (dạy lọc ngày "sargable") chấp nhận
`YEAR(created_at) = 2025 AND QUARTER(created_at) = 1` trên cả 4 test, cả hai engine.
Với 100.000 dòng, đáp án đó đọc nhiều dòng gấp 10–19 lần lời giải mẫu.

## Quyết định

1. **Đo "số dòng engine đọc", không đo giây.** Giây thay đổi theo máy (Mac/Windows,
   tải Docker); số dòng đọc thì không. Luôn so với lời giải mẫu trên cùng dữ liệu,
   ngưỡng mặc định 5 lần (`maxRowsReadRatio`).
   *Cập nhật theo trả lời của Alex:* 3 mức. Tối đa 3 lần là **quick**, 3–8 lần là
   **average** (vẫn tính đủ, chỉ có lời nhắc nhẹ), trên 8 lần là **slow**
   (`quickRowsReadRatio` = 3, `maxRowsReadRatio` = 8). Số mili giây chạy trên dữ liệu lớn
   được hiện để tham khảo, không dùng để chấm. Ở Dragon Warrior, bài tự giải đúng mà chậm
   vẫn tính **clean**, chỉ gắn thẻ "slow" trên Profile.
2. **PostgreSQL:** `EXPLAIN (ANALYZE, FORMAT JSON)`, cộng mọi node `*Scan` (trừ
   Bitmap Index Scan): (Actual Rows + Rows Removed by Filter) × Actual Loops.
3. **MySQL:** `EXPLAIN ANALYZE`. Số dòng thật trên dòng truy cập được tính SAU index
   condition pushdown, nên `YEAR()` đẩy vào index trông như rẻ. Vì vậy lấy
   max(ước lượng của optimizer, số thật) × loops; seed lớn phải chạy `ANALYZE TABLE`.
   Hash join "(no condition)" (MySQL làm vậy với join theo khoảng) được tính theo số cặp.
   Hệ quả: số của MySQL dao động nhẹ theo thống kê lấy mẫu (034: 30–43 nghìn so với
   2.314), nên ngưỡng chỉ nên đặt ở mức chênh lệch rõ ràng.
4. **Mỗi bài có speed check phải chứng minh hai chiều** trong `verify:curriculum`:
   `slowQueries` (đúng nhưng chậm, phải bị gắn "slow") và `fastQueries` (cách đúng
   khác, phải "fast"). Dữ liệu lớn cũng là một test ẩn: lời giải mẫu MySQL và PG
   phải ra cùng kết quả trên đó.
5. **Bỏ 020 khỏi khoá, thay bằng 007.** 020 dạy chính subquery tương quan; gắn "chậm"
   cho nó là dạy ngược.
6. **Góp ý viết gọn** là luật cố định trong `packages/shared/src/grading/style.ts`.
   Một luật chỉ hiện khi bài của người học phạm mà lời giải mẫu không phạm, nên
   không bao giờ chê thứ bài toán cần. Không luật nào bắn trên 69 lời giải mẫu.

## Chưa làm / rủi ro

- 3 bài "tidy this query" (PR sau).
- Chưa đo trên Windows. Số dòng đọc không phụ thuộc máy, nhưng nên nộp thử 1 bài có speed check.
- Mỗi lần nộp bài có speed check tốn thêm khoảng 0,5–1,5 giây để nạp dữ liệu lớn.
