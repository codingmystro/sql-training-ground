# CLAUDE.md

Luật làm việc của repo này nằm ở **[`AGENTS.md`](./AGENTS.md)** — đọc file đó trước
khi làm bất cứ việc gì. Đó là nguồn luật duy nhất, dùng chung cho mọi AI agent
(Claude Code, Antigravity, ...), nên luật không bị lệch giữa các tool.

Nhắc lại đúng một điều quan trọng nhất, để không bỏ sót:

> **Không bao giờ push trực tiếp vào `main`.** App có updater tự kéo `origin/main`
> về máy tác giả khi bấm "Update Now", nên `main` chính là bản đang chạy thật.
> Luôn làm trên nhánh riêng (`claude/<mô-tả>`) và mở pull request để tác giả tự merge.
