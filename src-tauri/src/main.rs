// Evita una ventana de consola extra en Windows en modo release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    app_escritores_lib::run()
}
