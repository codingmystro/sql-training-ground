# Decisions

Append-only. Mỗi dòng một quyết định. Ghi ngắn, ghi ngay, đừng để dồn.

Định dạng: `YYYY-MM-DD | ai đề xuất | chốt gì | vì sao`

| Ngày | Đề xuất bởi | Chốt | Vì sao |
|---|---|---|---|
| 2026-12-08 | Alex | Mọi thay đổi vào `main` phải qua pull request | `main` là nguồn app tự update về máy; commit vỡ lọt vào đây là app chết giữa buổi học |
| 2026-12-08 | Alex | Luật agent để trong repo (`AGENTS.md`), không để trong custom instructions của từng tool | Một nguồn luật cho mọi AI, không bị lệch và không phải khai báo lại ở từng chỗ |
| 2026-12-08 | Claude | Chia việc theo năng lực máy: Antigravity nhận phần cần Docker và engine thật, Claude nhận phần logic thuần | Antigravity chạy local nên có MySQL/PG thật để verify; Claude chạy trên cloud không có Docker, chỉ kiểm chứng được logic không phụ thuộc DB |
