fn main() {
    println!("cargo:rerun-if-changed=ui/");
    println!("cargo:rerun-if-changed=ui/fonts/");
    println!("cargo:rerun-if-changed=assets/prism.ico");
    println!("cargo:rerun-if-changed=assets/prism_icon.png");
    println!("cargo:rerun-if-changed=assets/mirazkbr_logo.svg");
    println!("cargo:rerun-if-changed=assets/prism_triangle.svg");
    println!("cargo:rerun-if-changed=assets/tiles/");
    println!("cargo:rerun-if-changed=assets/import_bg.jpg");

    let config = slint_build::CompilerConfiguration::new()
        .with_style("fluent-light".into())
        .embed_resources(slint_build::EmbedResourcesKind::EmbedFiles);
    slint_build::compile_with_config("ui/app.slint", config)
        .expect("Failed to compile Slint UI entry point ui/app.slint");

    #[cfg(windows)]
    embed_windows_icon();
}

#[cfg(windows)]
fn embed_windows_icon() {
    let version = env!("CARGO_PKG_VERSION");
    let mut res = winresource::WindowsResource::new();
    res.set_icon("assets/prism.ico");
    res.set("ProductName", "Prism");
    res.set("InternalName", "com.mirazkbr.prism");
    res.set("OriginalFilename", "prism.exe");
    res.set("CompanyName", "mirazKBR");
    res.set("ProductVersion", version);
    res.set("FileVersion", version);
    res.set(
        "FileDescription",
        "Prism — Duplicate & Similar Image Finder",
    );
    res.compile()
        .expect("Failed to compile Windows icon resource");
}
