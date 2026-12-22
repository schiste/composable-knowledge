pub mod catalogue;
mod maps;
pub mod package;
pub mod render;
pub mod server;

mod embedded {
    include!(concat!(env!("OUT_DIR"), "/embedded_packs.rs"));
}
