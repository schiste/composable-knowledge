//! Interactions that ask the reader to do something: check questions and terms on any scene,
//! and guesses and guided steps on a lab bench.

use std::collections::BTreeSet;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::package::{Citation, References, SceneAnswer};

const MAX_TERMS: usize = 4;

/// One question about the scene's answer. Every option explains itself, including the wrong ones.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SceneCheck {
    pub question: String,
    /// Two to five options.
    pub options: Vec<CheckOption>,
    /// Position of the right option, counted from 0.
    pub answer: usize,
    /// Claims that settle the question. The scene's answer must cite them too.
    pub claim_ids: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct CheckOption {
    pub text: String,
    /// Why this option is right, or the idea that makes it tempting and wrong.
    pub feedback: String,
}

/// A word in the answer that a newcomer can open to read its meaning.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SceneTerm {
    /// Written exactly as it appears in the answer.
    pub term: String,
    pub meaning: String,
    pub claim_ids: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewCheck {
    #[serde(flatten)]
    pub check: SceneCheck,
    #[serde(flatten)]
    pub references: References,
}

#[derive(Clone, Debug, Serialize)]
pub struct ViewTerm {
    #[serde(flatten)]
    pub term: SceneTerm,
    #[serde(flatten)]
    pub references: References,
}

/// A failed rule: its code, the path below the scene, and how to repair it.
pub(crate) type Problem = (&'static str, String, &'static str);

fn written(text: &str, limit: usize) -> bool {
    !text.trim().is_empty() && text.len() <= limit
}

/// A reader can only be asked about, or shown a definition from, evidence the scene already cites.
fn cited(claim_ids: &[String], answer: &SceneAnswer) -> bool {
    !claim_ids.is_empty() && claim_ids.iter().all(|id| answer.claim_ids.contains(id))
}

pub(crate) fn check_problems(check: &SceneCheck, answer: &SceneAnswer) -> Vec<Problem> {
    let texts: BTreeSet<_> = check
        .options
        .iter()
        .map(|option| option.text.trim())
        .collect();
    let rules = [
        (
            written(&check.question, 300),
            "INVALID_CHECK_QUESTION",
            "/check/question",
            "Ask one question of at most 300 bytes.",
        ),
        (
            (2..=5).contains(&check.options.len())
                && texts.len() == check.options.len()
                && check
                    .options
                    .iter()
                    .all(|option| written(&option.text, 200)),
            "INVALID_CHECK_OPTIONS",
            "/check/options",
            "Give two to five different options of at most 200 bytes each.",
        ),
        (
            check
                .options
                .iter()
                .all(|option| written(&option.feedback, 500)),
            "MISSING_CHECK_FEEDBACK",
            "/check/options",
            "Explain every option in at most 500 bytes. For a wrong one, name the idea that makes it tempting.",
        ),
        (
            check.answer < check.options.len(),
            "INVALID_CHECK_ANSWER",
            "/check/answer",
            "Point to the right option, counting from 0.",
        ),
        (
            cited(&check.claim_ids, answer),
            "CHECK_NOT_SUPPORTED_BY_ANSWER",
            "/check/claim_ids",
            "Cite claims that the scene's answer also cites, so the reader has met the evidence.",
        ),
    ];
    failed(rules)
}

pub(crate) fn term_problems(terms: &[SceneTerm], answer: &SceneAnswer) -> Vec<Problem> {
    let names: BTreeSet<_> = terms.iter().map(|term| &term.term).collect();
    failed([
        (
            terms.len() <= MAX_TERMS && names.len() == terms.len(),
            "INVALID_SCENE_TERMS",
            "/terms",
            "Define at most four different terms in a scene.",
        ),
        (
            terms.iter().all(|term| {
                written(&term.term, 80)
                    && written(&term.meaning, 400)
                    && answer.text.contains(&term.term)
            }),
            "TERM_NOT_IN_ANSWER",
            "/terms",
            "Write each term exactly as the answer does, with a meaning of at most 400 bytes.",
        ),
        (
            terms.iter().all(|term| cited(&term.claim_ids, answer)),
            "TERM_NOT_SUPPORTED_BY_ANSWER",
            "/terms",
            "Cite claims that the scene's answer also cites.",
        ),
    ])
}

fn failed<const N: usize>(
    rules: [(bool, &'static str, &'static str, &'static str); N],
) -> Vec<Problem> {
    rules
        .into_iter()
        .filter(|(holds, ..)| !holds)
        .map(|(_, code, path, repair)| (code, path.to_owned(), repair))
        .collect()
}

/// Datasets and graded lessons for a pack whose subject is a method.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Lab {
    pub datasets: Vec<LabDataset>,
    pub lessons: Vec<LabLesson>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct LabDataset {
    pub id: String,
    pub label: String,
    pub quantity: String,
    pub unit: String,
    pub note: String,
    pub values: Vec<f64>,
    /// Empty only for values invented for the lesson. The note must say so.
    pub evidence: Vec<Citation>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct LabLesson {
    pub scene_id: String,
    pub level: String,
    pub guess: LabGuess,
    pub steps: Vec<LabStep>,
}

/// The reader commits to a number before the bench shows the result.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct LabGuess {
    pub prompt: String,
    pub target: GuessTarget,
    pub low: f64,
    pub high: f64,
    pub step: f64,
    pub start: f64,
    pub unit: String,
    /// The bench state that settles the guess.
    pub settled_by: BenchState,
    pub explanation: String,
}

/// Results that the bench can measure.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum GuessTarget {
    MissingCounters,
    StandardError,
    ObservationsInside,
    StudentizedUpper,
    Misses,
}

/// A guided step ticks itself off when the bench reaches its goal.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct LabStep {
    pub text: String,
    pub goal: BenchState,
}

/// Settings and counts on the bench. Numbers are minimums and words must match.
#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(deny_unknown_fields, default)]
pub struct BenchState {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub draws: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resamples: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub confidence: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub experiments: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dataset: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub statistic: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub population: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub method: Option<String>,
    /// The resample or experiment the reader opened: `lowest`, `typical`, `highest`, `hit` or `miss`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub opened: Option<String>,
}
