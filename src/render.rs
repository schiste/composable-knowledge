use crate::package::{Media, Pack, View};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use serde::Serialize;
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

pub const UI_URI: &str = "ui://composable-knowledge/experience-v1.html";
pub const UI_MIME: &str = "text/html;profile=mcp-app";

const LICENSE: &str = include_str!("../LICENSE");
const HTML: &str = include_str!("../web/view.html");
const CSS: &str = include_str!("../web/view.css");
const JS: &str = concat!(
    include_str!("../web/mission.js"),
    "\n",
    include_str!("../web/view.js")
);
const MISSION_HTML: &str = include_str!("../web/mission.html");
const MISSION_CSS: &str = include_str!("../web/mission.css");

fn asset_preview(media: &Media) -> Option<String> {
    let source = match media.asset_path.as_deref()? {
        "data/assets/as11-40-5903.jpg" => {
            include_bytes!("../data/assets/as11-40-5903.jpg").as_slice()
        }
        "data/assets/paris-carnavalet-ph83254.jpg" => {
            include_bytes!("../data/assets/paris-carnavalet-ph83254.jpg").as_slice()
        }
        "data/assets/s69-39525.jpg" => include_bytes!("../data/assets/s69-39525.jpg").as_slice(),
        "data/assets/as11-36-5355.jpg" => {
            include_bytes!("../data/assets/as11-36-5355.jpg").as_slice()
        }
        "data/assets/as11-44-6550.jpg" => {
            include_bytes!("../data/assets/as11-44-6550.jpg").as_slice()
        }
        "data/assets/as11-44-6574.jpg" => {
            include_bytes!("../data/assets/as11-44-6574.jpg").as_slice()
        }
        "data/assets/as11-40-5961.jpg" => {
            include_bytes!("../data/assets/as11-40-5961.jpg").as_slice()
        }
        "data/assets/as11-44-6642.jpg" => {
            include_bytes!("../data/assets/as11-44-6642.jpg").as_slice()
        }
        "data/assets/as11-44-6667.jpg" => {
            include_bytes!("../data/assets/as11-44-6667.jpg").as_slice()
        }
        "data/assets/apollo11-usn-splashdown.jpg" => {
            include_bytes!("../data/assets/apollo11-usn-splashdown.jpg").as_slice()
        }
        "data/assets/as11-36-5298.jpg" => {
            include_bytes!("../data/assets/as11-36-5298.jpg").as_slice()
        }
        "data/assets/as11-36-5313.jpg" => {
            include_bytes!("../data/assets/as11-36-5313.jpg").as_slice()
        }
        "data/assets/as11-44-6692.jpg" => {
            include_bytes!("../data/assets/as11-44-6692.jpg").as_slice()
        }
        _ => return None,
    };
    let digest = media.metadata.get("asset")?.get("sha256")?.as_str()?;
    if format!("{:x}", Sha256::digest(source)) != digest {
        return None;
    }
    Some(format!(
        "data:image/jpeg;base64,{}",
        STANDARD.encode(source)
    ))
}

fn json_for_html(value: &impl Serialize) -> Result<String, serde_json::Error> {
    Ok(serde_json::to_string(value)?
        .replace('<', "\\u003c")
        .replace('>', "\\u003e")
        .replace('&', "\\u0026")
        .replace('\u{2028}', "\\u2028")
        .replace('\u{2029}', "\\u2029"))
}

pub fn app_html(packs: &[Pack]) -> Result<String, serde_json::Error> {
    let previews: Map<String, Value> = packs
        .iter()
        .flat_map(|pack| &pack.media)
        .filter(|record| record.rights.embed)
        .filter_map(|record| {
            let url = asset_preview(record)?;
            Some((record.id.clone(), Value::String(url)))
        })
        .collect();
    let script = format!(
        "globalThis.ckBundledPreviews = {};\n{JS}",
        json_for_html(&previews)?
    );
    Ok(document(&script, "null"))
}

pub fn export_html(mut view: View, pack: &Pack) -> Result<String, serde_json::Error> {
    let preview_mode = view.components.iter().any(|component| {
        component.kind == "media@0.1" && component.mode.as_deref() == Some("preview")
    });
    for record in view.media.iter_mut().filter(|_| preview_mode) {
        record.preview_url = pack
            .media
            .iter()
            .find(|asset| asset.id == record.id && asset.rights.copy)
            .and_then(asset_preview);
    }
    Ok(document(JS, &json_for_html(&view)?))
}

fn document(script: &str, data: &str) -> String {
    let script = format!(
        "/*
{LICENSE}
*/
{script}"
    );
    HTML.replacen("/*__VIEW_CSS__*/", &format!("{CSS}\n{MISSION_CSS}"), 1)
        .replacen("<!--__MISSION_HTML__-->", MISSION_HTML, 1)
        .replacen("/*__VIEW_JS__*/", &script, 1)
        .replacen("__VIEW_DATA__", data, 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleared_previews_match_bundled_asset_digests() {
        let catalogue = crate::catalogue::Catalogue::load().unwrap();
        for media in catalogue.packs.iter().flat_map(|pack| &pack.media) {
            if media.rights.embed || media.rights.copy {
                assert!(
                    asset_preview(media).is_some(),
                    "Missing or changed preview for {}",
                    media.id
                );
            }
        }
    }

    #[test]
    fn inline_data_cannot_end_the_script_element() {
        let data = json_for_html(&"</script><script>alert(1)</script>").unwrap();
        assert!(!data.contains('<'));
        assert_eq!(
            serde_json::from_str::<String>(&data).unwrap(),
            "</script><script>alert(1)</script>"
        );
    }
}
