fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&["file_action"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("invalid application manifest");
}
