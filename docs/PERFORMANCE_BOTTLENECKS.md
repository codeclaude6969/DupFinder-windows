# ClearFrame স্ক্যানিং ও পারফরম্যান্স বটলনেক বিশ্লেষণ (ধাপে ধাপে ফিক্স গাইড)

এই ডকুমেন্টে ClearFrame-এর সম্পূর্ণ Rust + Slint কোডবেস (`clearframe/src/`) অডিট করে স্ক্যানিং ধীর হওয়ার **সবগুলো বটলনেক** এবং সেগুলো **ধাপে ধাপে (Step-by-Step) ফিক্স করার রোডম্যাপ** বাংলায় দেওয়া হলো।

---

## ১. ইতিমধ্যে ফিক্স করা বটলনেকসমূহ (Completed)
- **Full-res EXIF রোটেশন ও ডাবল পিক্সেল লুপ অপসারণ (`hashing/perceptual.rs`, `hashing/vision_ai.rs`):** এখন প্রথমেই strided ডাউনস্যাম্পলিংয়ে `64×64` তৈরি করে তার ওপর EXIF অরিয়েন্টেশন প্রয়োগ করা হয় এবং একই বাফার থেকে `32×32` luma ও Vision AI বের করা হয়।
- **BK-Tree `O(N²)` রেডিয়াস ক্যালিব্রেশন (`hashing/cluster.rs`):** ডিফল্ট `88%` থ্রেশহোল্ডে কোয়েরি রেডিয়াস `25` থেকে `15`-এ নামিয়ে আনায় `O(N log N)` স্পিড ফিরে এসেছে।
- **ডাবল Exact স্ক্যান অপসারণ (`hashing/mod.rs`):** `find_exact_groups` দুবার চলার বদলে একবার চলে।
- **লাইটওয়েট UI প্রগ্রেস সিঙ্ক (`app/presenter.rs`, `main.rs`):** স্ক্যান চলাকালীন প্রতি 80ms-এ পুরো Slint মডেল রিবিল্ড না করে শুধু প্রগ্রেস বার আপডেট হয়।
- **বড় JPEG ছবিতে EXIF থাম্বনেইল ফাস্ট-পাথ (`hashing/exif_orient.rs`, `hashing/perceptual.rs`):** বড় JPEG ছবির পুরো ২৪–৪৮MP ডিকোড না করে `<= 128 KiB` হেডার থেকে IFD1 এমবেডেড থাম্বনেইল (`>= 128×96`) ও `SOF0..SOF2` ডাইমেনশন পড়া হয়; মূল ছবির aspect ratio-র সাথে `±2%` মিললে সরাসরি থাম্বনেইল ডিকোড করে `64×64` নেওয়া হয়, নইলে নিরাপদভাবে `ImageReader::decode()` ফলব্যাক চলে।
- **`fs_walker`-এ প্যারালাল `symlink_metadata` ও Lazy মেটাডাটা (`fs_walker/mod.rs`, `hashing/exact.rs`, `hashing/cluster.rs`):** `jwalk` দিয়ে কেবল প্রাথমিক পাথ সংগ্রহ করে সব CPU কোরে `rayon::par_iter()` দিয়ে একসাথে `fs::symlink_metadata` পড়া হয়, এবং `recycle_support` ও `identity` কেবল ম্যাচ হওয়া ডুপ্লিকেট/সিমিলার গ্রুপের সদস্যদের জন্য `populate_matched_entry_metadata` দিয়ে অলসভাবে (lazy) নির্ণয় করা হয়।
- **পার্সিস্টেন্ট ডিস্ক সিগনেচার ক্যাশ (`hashing/cache.rs`, `hashing/mod.rs`):** `%LOCALAPPDATA%\ClearFrame\signature_cache.bin`-এ বাইনারি ফরম্যাটে `(path, size_bytes, modified_epoch_secs)`-এর বিপরীতে `partial_hash`, `full_blake3`, `dhash`/`v_dhash`/`phash` ও `VisionDescriptor` সেভ থাকে; পরের স্ক্যানে অপরিবর্তিত ফাইল ডিকোড/হ্যাশিং সম্পূর্ণ স্কিপ হয়।
- **LPT সিডিউলিং ও আনবাউন্ডেড `par_iter()` (`hashing/mod.rs`):** `chunks(128)` থ্রেড ব্যারিয়ার সরিয়ে ডিকোড তালিকা `size_bytes` অনুযায়ী বড় থেকে ছোট ক্রমে (LPT) সাজিয়ে পুরো `decode_indices.par_iter()` একসাথে চালানো হয় এবং `AtomicUsize` + `Mutex<Instant>` দিয়ে প্রতি 80ms-এ UI-তে প্রগ্রেস পাঠানো হয়।
- **`Exact` হ্যাশিংয়ে বাফার পুনর্ব্যবহার ও ডাইমেনশন ডিডুপ্লিকেশন (`hashing/exact.rs`):** `thread_local!` (`RefCell<Vec<u8>>`) দিয়ে প্রতিটি `rayon` ওয়ার্কার থ্রেডে `128 KiB` বাফার পুনর্ব্যবহার করা হয়, এবং ডাইমেনশন ও EXIF অরিয়েন্টেশন কেবল নিশ্চিত `full_blake3` গ্রুপের প্রথম ছবিটি থেকে একবার (`read_jpeg_fast_info`/একটি ওপেন) পড়ে বাকি কপিতে কপি করা হয়।
- **জিরো-অ্যালোকেশন BK-Tree ও ডিলিট-পাথ প্রুনিং (`hashing/bktree.rs`, `hashing/cluster.rs`, `safety/mod.rs`, `app/controller.rs`):** `BkTree::query_into` ও স্ট্যাম্প অ্যারে দিয়ে ক্লাস্টারিংয়ের ~৫০,০০০ `Vec` অ্যালোকেশন সরানো হয়েছে এবং `CleanupOutcome.deleted_paths` ব্যবহার করায় রিসাইকেলের পর ডিস্ক `path.exists()` স্ক্যান (syscall) ০-এ নেমেছে।
- **Async ব্যাকগ্রাউন্ড থাম্বনেইল ও প্রিভিউ ডিকোডার (`app/image_cache.rs`, `app/presenter.rs`):** UI থ্রেডে সিঙ্ক্রোনাস ডিকোডিং সরিয়ে `mpsc` চ্যানেল ও প্রিভিউ-প্রায়োরিটি ডিডুপ্লিকেটেড ওয়ার্কার থ্রেডে `SharedPixelBuffer` তৈরি করে `weak.upgrade_in_event_loop(...)` দিয়ে সরাসরি Slint UI-তে বসানো হয়—গ্রুপ বদলালেও UI সম্পূর্ণ ফ্রি থাকে।

---

## ২. ফিক্স স্ট্যাটাস (All Planned Bottlenecks Resolved)

সকল **৭টি** চিহ্নিত বটলনেক (#১ থেকে #৭) ও প্রাথমিক ৪টি কোডবেস বটলনেক ইতিমধ্যে ফিক্স ও কোডে যুক্ত করা হয়েছে।
