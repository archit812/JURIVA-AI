fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/documents.m");
        println!("cargo:rerun-if-changed=src/court.m");
        cc::Build::new()
            .file("src/documents.m")
            .file("src/court.m")
            .flag("-fobjc-arc")
            .flag("-fblocks")
            .compile("documents");
        for framework in [
            "AppKit",
            "Vision",
            "WebKit",
            "ImageIO",
            "CoreText",
            "CoreGraphics",
            "PDFKit",
            "LocalAuthentication",
        ] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
    }
    tauri_build::build()
}
