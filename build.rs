fn main() {
    println!("cargo:rerun-if-changed=ui/");
    let config = slint_build::CompilerConfiguration::new()
        .with_style("fluent-light".into());
    slint_build::compile_with_config("ui/app.slint", config)
        .expect("Failed to compile Slint UI entry point ui/app.slint");
}
