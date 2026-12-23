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
    include_str!("../web/learn.js"),
    "\n",
    include_str!("../web/mission-motion.js"),
    "\n",
    include_str!("../web/mission.js"),
    "\n",
    include_str!("../web/journey-land.js"),
    "\n",
    include_str!("../web/journey.js"),
    "\n",
    include_str!("../web/lab-math.js"),
    "\n",
    include_str!("../web/lab.js"),
    "\n",
    include_str!("../web/view.js")
);
// An inline icon keeps exported files free of network requests.
const FAVICON: &str = r##"<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23101821'/%3E%3Cpath d='M7 22Q16 2 25 14' fill='none' stroke='%23aaffdf' stroke-width='2.5'/%3E%3Ccircle cx='7' cy='22' r='3.5' fill='%23aaffdf'/%3E%3Ccircle cx='25' cy='14' r='3.5' fill='%23aaffdf'/%3E%3C/svg%3E">"##;
const MISSION_HTML: &str = include_str!("../web/mission.html");
const MISSION_CSS: &str = include_str!("../web/mission.css");
const JOURNEY_HTML: &str = include_str!("../web/journey.html");
const JOURNEY_CSS: &str = include_str!("../web/journey.css");
const LAB_HTML: &str = include_str!("../web/lab.html");
const LAB_CSS: &str = include_str!("../web/lab.css");
const LEARN_CSS: &str = include_str!("../web/learn.css");

fn asset_preview(media: &Media) -> Option<String> {
    let path = media.asset_path.as_deref()?;
    let (_, mime, source) = crate::embedded::ASSETS
        .iter()
        .find(|(key, _, _)| *key == path)?;
    let digest = media.metadata.get("asset")?.get("sha256")?.as_str()?;
    if format!("{:x}", Sha256::digest(source)) != digest {
        return None;
    }
    Some(format!("data:{mime};base64,{}", STANDARD.encode(source)))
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
            Some((record.preview_key()?, Value::String(url)))
        })
        .collect();
    let script = format!(
        "globalThis.ckBundledPreviews = {};\n{JS}",
        json_for_html(&previews)?
    );
    Ok(document(
        "<title>Composable Knowledge</title>",
        &script,
        "null",
        "Use the text result in the conversation to read the collection.",
    ))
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
    let summary = (view.language.split('-').next() == Some("en")).then_some(pack.summary.as_str());
    Ok(document(
        &page_head(&view.title, summary),
        JS,
        &json_for_html(&view)?,
        &view.fallback,
    ))
}

fn escape_html(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

// Exports are opened, bookmarked and shared without running the script first.
fn page_head(title: &str, summary: Option<&str>) -> String {
    let title = escape_html(title);
    let mut head = format!(
        "<title>{title}</title>\n  <meta property=\"og:type\" content=\"article\">\n  <meta property=\"og:title\" content=\"{title}\">\n  {FAVICON}"
    );
    if let Some(summary) = summary {
        let summary = escape_html(summary);
        head.push_str(&format!(
            "\n  <meta name=\"description\" content=\"{summary}\">\n  <meta property=\"og:description\" content=\"{summary}\">"
        ));
    }
    head
}

fn document(head: &str, script: &str, data: &str, fallback: &str) -> String {
    let script = format!(
        "/*
{LICENSE}
*/
{script}"
    );
    HTML.replacen(
        "/*__VIEW_CSS__*/",
        &format!("{CSS}\n{LEARN_CSS}\n{MISSION_CSS}\n{JOURNEY_CSS}\n{LAB_CSS}"),
        1,
    )
    .replacen("<!--__PAGE_HEAD__-->", head, 1)
    .replacen("<!--__MISSION_HTML__-->", MISSION_HTML, 1)
    .replacen("<!--__JOURNEY_HTML__-->", JOURNEY_HTML, 1)
    .replacen("<!--__LAB_HTML__-->", LAB_HTML, 1)
    .replacen("/*__VIEW_JS__*/", &script, 1)
    .replacen("__VIEW_DATA__", data, 1)
    .replacen("__TEXT_FALLBACK__", &escape_html(fallback), 1)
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

    #[test]
    fn export_names_and_describes_the_page_before_scripts_run() {
        let head = page_head("A \"B\" <C>", Some("D & E"));
        assert!(head.contains("<title>A &quot;B&quot; &lt;C&gt;</title>"));
        assert!(head.contains("name=\"description\" content=\"D &amp; E\""));
        assert!(!page_head("Titre", None).contains("description"));

        let catalogue = crate::catalogue::Catalogue::load().unwrap();
        for pack in &catalogue.packs {
            let draft = crate::package::starter_draft(
                pack,
                crate::package::Target::SiteExport,
                &pack.title,
                "en",
            );
            let html = export_html(crate::package::build_view(&draft, pack), pack).unwrap();
            let (head, _) = html.split_once("<style>").unwrap();
            assert!(head.contains(&format!("<title>{}</title>", escape_html(&pack.title))));
            assert!(head.contains(&escape_html(&pack.summary)));
        }
        assert!(
            app_html(&[])
                .unwrap()
                .contains("<title>Composable Knowledge</title>")
        );
    }

    #[test]
    fn static_text_fallback_is_html_escaped() {
        let html = document("", "", "null", "<checkpoint> A & B");
        assert!(html.contains("&lt;checkpoint&gt; A &amp; B"));
        assert!(!html.contains("<checkpoint>"));
    }
}
