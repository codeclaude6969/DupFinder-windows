# Roadmap

- **Alpha Phase 1 (`v0.1.0`) — Core Architecture, Light Theme UI & Safety Guards**: Complete
  - Modular Rust domain, Windows-safe filesystem walker, BLAKE3 exact pipeline, 64-bit dHash perceptual similarity pipeline, Recycle Bin safety validation, Slint light component library, and interactive React UI simulator.
- **Alpha Phase 2 (`v0.2.0` -> `v0.3.8`) — Offline Hybrid AI, 4-Stage Guided UI & Batch Workflows**: Complete
  - 5-signal Hybrid AI similarity scoring (`pHash`, `H/V dHash`, Sobel HOG, 4x4 Luma, Opponent Chroma/Palette), persistent signature disk cache, parallel `jwalk` traversal, and LIFO-prioritized image preview decoding.
  - Complete 4-stage light-blue wizard UI (`v0.3.8`): Mode Landing (`Duplicates` / `Similar Photos`), Drive & Folder Selector with `Select All`, Live Circular Progress Gauge with elapsed timer & found-bytes telemetry, and Results Stage featuring `Size | Quantity` sidebar, `Auto select ▾`, Grid View & Details List View, per-section Batch Delete (`All`, `Duplicates`, `Similar`, `Selected`), Split/Overlay Large Compare viewer, and auto Windows GitHub Releases.
- **Next Milestone — Beta (`v0.4.0`)**: Ready to proceed
  - Installer packaging (MSIX / Inno Setup), automated perceptual regression test suite on real photo sets, and telemetry-free crash/diagnostic log export.
