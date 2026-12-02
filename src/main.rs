use std::{env, error::Error, fs, net::SocketAddr};

use composable_knowledge::{
    catalogue::Catalogue,
    package::{Target, starter_draft},
    server::{PublicApp, export_draft, public_router},
};

const USAGE: &str = "Usage: composable-knowledge [serve | stdio | export <topic-id> <output.html> | export-draft <draft.json> <output.html>]";

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args().skip(1).collect();
    match args.as_slice() {
        [] => serve().await,
        [command] if command == "serve" => serve().await,
        [command] if command == "stdio" => {
            composable_knowledge::server::serve_stdio(Catalogue::load()?).await
        }
        [flag] if flag == "--help" || flag == "-h" => {
            println!("{USAGE}");
            Ok(())
        }
        [command, topic, output] if command == "export" => {
            let catalogue = Catalogue::load()?;
            let pack = catalogue.pack(topic).ok_or("Unknown checked topic")?;
            let draft = starter_draft(pack, Target::SiteExport, &pack.title, "en");
            fs::write(output, export_draft(&draft, pack)?)?;
            Ok(())
        }
        [command, input, output] if command == "export-draft" => {
            let draft: composable_knowledge::package::Draft =
                serde_json::from_slice(&fs::read(input)?)?;
            let catalogue = Catalogue::load()?;
            let pack = catalogue
                .pack_for_draft(&draft)
                .ok_or("Unknown checked topic")?;
            fs::write(output, export_draft(&draft, pack)?)?;
            Ok(())
        }
        _ => Err(USAGE.into()),
    }
}

async fn serve() -> Result<(), Box<dyn Error>> {
    let address: SocketAddr = env::var("CK_BIND")
        .unwrap_or_else(|_| "127.0.0.1:8787".into())
        .parse()?;
    let mut hosts = vec!["localhost".into(), "127.0.0.1".into(), "::1".into()];
    hosts.extend(env_list("CK_ALLOWED_HOSTS"));
    let public_app = PublicApp::new(
        env::var("CK_PUBLIC_ORIGIN").ok(),
        env::var("CK_OPENAI_APPS_CHALLENGE").ok(),
    )?;
    let service = public_router(
        Catalogue::load()?,
        hosts,
        env_list("CK_ALLOWED_ORIGINS"),
        public_app,
    )?;
    let listener = tokio::net::TcpListener::bind(address).await?;
    eprintln!(
        "Composable Knowledge MCP is listening on http://{}/mcp",
        listener.local_addr()?
    );
    axum::serve(listener, service)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}

fn env_list(key: &str) -> Vec<String> {
    env::var(key)
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
        .collect()
}
