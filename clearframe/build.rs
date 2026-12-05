fn main() {
    println!("cargo:rerun-if-changed=ui/");
    println!("cargo:rerun-if-changed=assets/clearframe.ico");
    println!("cargo:rerun-if-changed=assets/clearframe_icon.png");

    let config = slint_build::CompilerConfiguration::new().with_style("fluent-light".into());
    slint_build::compile_with_config("ui/app.slint", config)
        .expect("Failed to compile Slint UI entry point ui/app.slint");

    #[cfg(windows)]
    embed_windows_icon();
}

#[cfg(windows)]
fn embed_windows_icon() {
    let version = env!("CARGO_PKG_VERSION");
    let mut res = winresource::WindowsResource::new();
    res.set_icon("assets/clearframe.ico");
    res.set("ProductName", "ClearFrame");
    res.set("ProductVersion", version);
    res.set("FileVersion", version);
    res.set(
        "FileDescription",
        "ClearFrame — Duplicate & Similar Image Finder",
    );
    res.compile()
        .expect("Failed to compile Windows icon resource");
}
