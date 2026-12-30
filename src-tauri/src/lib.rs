//! Shell Tauri 2 d'Artech Marbrerie.
//! Rust minimal : toute la logique métier est en TypeScript (src/).
//! Les plugins (SQL, updater, sauvegardes…) seront ajoutés par l'agent A4.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("erreur au démarrage d'Artech Marbrerie");
}
