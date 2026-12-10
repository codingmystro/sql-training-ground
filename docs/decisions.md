# Decisions

Append-only. Mỗi dòng một quyết định. Ghi ngắn, ghi ngay, đừng để dồn.

Định dạng: `YYYY-MM-DD | ai đề xuất | chốt gì | vì sao`

| Ngày | Đề xuất bởi | Chốt | Vì sao |
|---|---|---|---|
| 2026-12-08 | Alex | Mọi thay đổi vào `main` phải qua pull request | `main` là nguồn app tự update về máy; commit vỡ lọt vào đây là app chết giữa buổi học |
| 2026-12-08 | Alex | Luật agent để trong repo (`AGENTS.md`), không để trong custom instructions của từng tool | Một nguồn luật cho mọi AI, không bị lệch và không phải khai báo lại ở từng chỗ |
| 2026-12-08 | Claude | Chia việc theo năng lực máy: Antigravity nhận phần cần Docker và engine thật, Claude nhận phần logic thuần | Antigravity chạy local nên có MySQL/PG thật để verify; Claude chạy trên cloud không có Docker, chỉ kiểm chứng được logic không phụ thuộc DB |
| 2026-12-09 | Alex | PR chạm `docker/`, đường dẫn file hay script khởi động phải có output Alex tự chạy trên cả Windows và Mac trước khi merge (checklist trong `AGENTS.md`) | Claude chạy cloud không có Docker, Antigravity verify trong Linux VM; chưa agent nào chạy trên đúng hai máy thật |
| 2026-12-09 | Alex | Mọi ảnh chụp cho PR đẩy vào nhánh cố định `pr-assets` theo thư mục `pr-<số>/`, không tạo nhánh riêng từng PR và không xoá nhánh này | Tạo nhánh orphan riêng cho từng PR gây rác danh sách nhánh mà không xoá được vì link ảnh trong mô tả PR cũ sẽ gãy |
| 2026-12-09 | Claude | "Review My Solution" khoá cho tới khi đã pass bài ở đúng engine đó (chặn cả ở API) | Bản offline hiện SQL mẫu của engine kia, nên mở trước khi pass là xem đáp án mà không ghi nhận `viewedSolution` |
| 2026-12-09 | Alex | Làm khoá "Faster and Cleaner SQL": chấm tốc độ bằng số dòng engine đọc so với lời giải mẫu (không dùng giây), góp ý viết gọn chỉ hiện sau khi pass | Đáp án chậm như `YEAR(created_at)` vẫn pass bài 034; số giây đổi theo máy, số dòng đọc thì không |
| 2026-12-09 | Alex | Tốc độ có 3 mức: quick (≤ 3 lần số dòng đọc của lời giải mẫu), average (3–8 lần, vẫn tính đủ), slow (> 8 lần). Đáp án tự giải đúng nhưng chậm vẫn tính clean ở Dragon Warrior, chỉ gắn thẻ slow | Alex muốn không khắt khe với mức quick và coi chậm là thứ để cải thiện, không phải lỗi; số giây chỉ để tham khảo vì đổi theo máy |
| 2026-12-10 | Alex + Claude | Test sai hiện "Your result" cạnh "Expected result", ghép dòng theo giá trị (không theo vị trí); nút "Explain my mistake" dùng Gemini (key miễn phí), không trừ điểm, không ghi `hint_used` | Ghép theo vị trí làm 1 dòng thừa kéo mọi dòng sau thành sai. AI không được thấy SQL mẫu, hint hay dialect notes; câu trả lời lộ đáp án bị chặn và thay bằng giải thích offline |
