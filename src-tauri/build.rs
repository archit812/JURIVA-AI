fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/documents.m");
        println!("cargo:rerun-if-changed=src/court.m");
        println!("cargo:rerun-if-changed=src/calendar.m");
        println!("cargo:rerun-if-changed=src/voice.m");
        println!("cargo:rerun-if-changed=src/research.m");
        let mut build = cc::Build::new();
        if std::env::var_os("CARGO_FEATURE_SMOKE_TEST").is_some() {
            build.define("JURIVA_SMOKE", "1");
        }
        build
            .file("src/documents.m")
            .file("src/court.m")
            .file("src/calendar.m")
            .file("src/voice.m")
            .file("src/research.m")
            .flag("-fobjc-arc")
            .flag("-fblocks")
            .compile("documents");
        for framework in [
            "NaturalLanguage",
            "AppKit",
            "Vision",
            "WebKit",
            "ImageIO",
            "CoreText",
            "CoreGraphics",
            "PDFKit",
            "EventKit",
            "Speech",
            "AVFoundation",
            "AVFAudio",
            "LocalAuthentication",
        ] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
    }
    tauri_build::build()
}
