# Roadmap

- **Alpha Phase 1 (`v0.1.0`) — Core Architecture, Light Theme UI & Safety Guards**: Complete
  - Modular Rust domain, Windows-safe filesystem walker, BLAKE3 exact pipeline, 64-bit dHash perceptual similarity pipeline, Recycle Bin safety validation, Slint light component library, and interactive React UI simulator.
- **Alpha Phase 2 (`v0.2.0` -> `v0.3.5`) — Offline Hybrid AI, Light Glass UI & Crash Hardening**: Complete
  - 5-signal Hybrid AI similarity scoring (`pHash`, `H/V dHash`, Sobel HOG, 4x4 Luma, Opponent Chroma/Palette), persistent signature disk cache, parallel `jwalk` traversal, light white-first glass UI (`clearframe/ui/theme.slint`) with Large View zoom/pan and Split/Overlay wipe.
  - Stack-overflow, OOM, and decode-panic hardening (`v0.3.5`), filtered active-group selection sync, 48–61MP camera decode budget, UI-safe live regrouping, authoritative versioning, Recycle Bin toast (`toast.slint`), contextual Empty States, Keep vs Remove diff cues, conditional Warnings filter chip, scan file count + ETA progress, and automatic Windows GitHub Release publishing (`push` + `workflow_dispatch`).
- **Next Milestone — Beta (`v0.4.0`)**: Ready to proceed
  - Installer packaging (MSIX / Inno Setup), automated perceptual regression test suite on real photo sets, and telemetry-free crash/diagnostic log export.
