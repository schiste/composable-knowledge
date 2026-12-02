use std::sync::LazyLock;

use serde::Deserialize;
use serde_json::{Value, json};

use crate::package::OrientationPlaceRef;

pub(crate) const CITY_INDEX: &str = include_str!("../data/cities-v5.1.2.json");
pub(crate) const CITY_SOURCE_ID: &str = "natural-earth-places";
pub(crate) const CITY_SOURCE_VERSION: &str = "5.1.2";
pub(crate) const CITY_SOURCE_URL: &str = "https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_populated_places_simple.geojson";
pub(crate) const CITY_SOURCE_CREDIT: &str = "Natural Earth";
pub(crate) const CITY_SOURCE_TERMS: &str = "https://www.naturalearthdata.com/about/terms-of-use/";
pub(crate) const CITY_ROLE: &str = "city_reference_point";
pub(crate) const CITY_PRECISION: &str = "generalized_reference";

#[derive(Deserialize)]
pub(crate) struct City {
    pub id: u64,
    pub name: String,
    pub country: String,
    country_code: String,
    pub coordinates: [f64; 2],
}

static CITIES: LazyLock<Vec<City>> = LazyLock::new(|| {
    serde_json::from_str(CITY_INDEX).expect("bundled Natural Earth city index is valid")
});

pub(crate) fn resolve_city(reference: &OrientationPlaceRef) -> Option<&'static City> {
    if reference.source_id != CITY_SOURCE_ID || reference.source_version != CITY_SOURCE_VERSION {
        return None;
    }
    CITIES.iter().find(|city| city.id == reference.city_id)
}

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
                    "coordinate_role": CITY_ROLE,
                    "precision": CITY_PRECISION,
                    "orientation_ref": OrientationPlaceRef {
                        city_id: city.id,
                        source_id: CITY_SOURCE_ID.into(),
                        source_version: CITY_SOURCE_VERSION.into(),
                    }
                }
            })
        })
        .collect();
    json!({
        "type": "FeatureCollection",
        "features": places,
        "total_matches": count,
        "source": {"id": CITY_SOURCE_ID, "version": CITY_SOURCE_VERSION, "url": CITY_SOURCE_URL,
            "credit": CITY_SOURCE_CREDIT, "rights": "public_domain", "terms_url": CITY_SOURCE_TERMS},
        "scope": "A selection of major cities and capitals for modern geographic orientation.",
        "limitations": ["Coordinates represent city reference points. Verify locations for individual events, buildings and historical boundaries separately."]
    })
}
