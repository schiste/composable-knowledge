pub mod catalogue;
pub mod learning;
mod maps;
pub mod package;
pub mod render;
pub mod server;

mod embedded {
    include!(concat!(env!("OUT_DIR"), "/embedded_packs.rs"));
}
