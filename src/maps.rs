use std::sync::LazyLock;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const PLACE_SOURCE: &str = "https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_populated_places_simple.geojson";

#[derive(Deserialize, Serialize)]
struct City {
    id: u64,
    name: String,
    country: String,
    country_code: String,
    coordinates: [f64; 2],
}

static CITIES: LazyLock<Vec<City>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../data/cities-v5.1.2.json"))
        .expect("bundled Natural Earth city index is valid")
});

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlaceSearch {
    pub query: String,
    pub country_code: Option<String>,
    pub limit: Option<usize>,
}

pub fn search_places(input: PlaceSearch) -> Value {
    let name = input.query.trim().to_lowercase();
    let country = input.country_code.as_deref().map(str::trim);
    let mut matches: Vec<_> = CITIES
        .iter()
        .filter_map(|city| {
            if country.is_some_and(|code| !city.country_code.eq_ignore_ascii_case(code)) {
                return None;
            }
            let candidate = city.name.to_lowercase();
            candidate
                .starts_with(&name)
                .then_some((candidate != name, city))
        })
        .collect();
    matches.sort_by_key(|(prefix, city)| (*prefix, &city.name, &city.country, city.id));
    let count = matches.len();
    let places: Vec<_> = matches
        .into_iter()
        .take(input.limit.unwrap_or(8).clamp(1, 25))
        .map(|(_, city)| {
            json!({
                "type": "Feature",
                "id": city.id,
                "geometry": {"type": "Point", "coordinates": city.coordinates},
                "properties": {
                    "name": city.name,
                    "country": city.country,
                    "country_code": city.country_code,
                    "coordinate_role": "city_reference_point",
                    "precision": "generalized_reference"
                }
            })
        })
        .collect();
    json!({
        "type": "FeatureCollection",
        "features": places,
        "total_matches": count,
        "source": {"id": "natural-earth-places", "version": "5.1.2", "url": PLACE_SOURCE,
            "credit": "Natural Earth", "rights": "public_domain"},
        "scope": "A selection of major cities and capitals for modern geographic orientation.",
        "limitations": ["Coordinates represent city reference points. Verify locations for individual events, buildings and historical boundaries separately."]
    })
}
