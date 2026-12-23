//! Interactions that ask the reader to do something: guesses, check questions and terms on any
//! scene, and guesses and guided steps on a lab bench.

use std::collections::BTreeSet;

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::package::{Citation, Measurement, References, Scene, SceneAnswer};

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

/// A number the reader commits to before the answer appears. The pinned record settles it.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SceneGuess {
    /// The question alone. The result must not appear in it, or in the scene's title or question.
    pub prompt: String,
    /// A claim with a recorded measurement, which the scene's answer also cites.
    pub claim_id: String,
    /// The slider's ends, in the measurement's unit. The recorded value lies between them.
    pub low: f64,
    pub high: f64,
    pub step: f64,
    /// Where the slider rests at first, away from the recorded value.
    pub start: f64,
    /// What the result shows, read after the guess.
    pub explanation: String,
}

/// The recorded value and unit come from the pack, never from the draft.
#[derive(Clone, Debug, Serialize)]
pub struct ViewGuess {
    #[serde(flatten)]
    pub guess: SceneGuess,
    pub value: f64,
    pub unit: String,
    #[serde(flatten)]
    pub references: References,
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

/// Whether any number in the text equals the value, written as 8.62, 8,62 or 35,545.6.
fn states(text: &str, value: f64) -> bool {
    text.split(|c: char| !c.is_ascii_digit() && c != '.' && c != ',')
        .map(|number| number.trim_matches(['.', ',']))
        .any(|number| {
            [number.replace(',', ""), number.replace(',', ".")]
                .iter()
                .any(|number| number.parse() == Ok(value))
        })
}

pub(crate) fn guess_problems(
    guess: &SceneGuess,
    scene: &Scene,
    recorded: Option<&Measurement>,
) -> Vec<Problem> {
    let SceneGuess {
        low,
        high,
        step,
        start,
        ..
    } = *guess;
    let value = recorded.map(|measurement| measurement.value);
    failed([
        (
            written(&guess.prompt, 300) && written(&guess.explanation, 500),
            "INVALID_GUESS_TEXT",
            "/guess",
            "Ask for one number in at most 300 bytes, and explain the result in at most 500.",
        ),
        (
            scene.answer.claim_ids.contains(&guess.claim_id),
            "GUESS_NOT_SUPPORTED_BY_ANSWER",
            "/guess/claim_id",
            "Cite a claim that the scene's answer also cites.",
        ),
        (
            recorded.is_some(),
            "GUESS_WITHOUT_MEASUREMENT",
            "/guess/claim_id",
            "Use a claim that records a measurement, or ask a check question instead.",
        ),
        (
            [low, high, step, start]
                .iter()
                .all(|number| number.is_finite())
                && step > 0.0
                && step <= high - low
                && (low..=high).contains(&start)
                && value.is_none_or(|value| low < value && value < high && start != value),
            "INVALID_GUESS_RANGE",
            "/guess",
            "Let the slider run past the recorded value on both sides and start away from it.",
        ),
        (
            value.is_none_or(|value| {
                [&guess.prompt, &scene.title, &scene.question]
                    .iter()
                    .all(|text| !states(text, value))
            }),
            "GUESS_GIVES_AWAY_RESULT",
            "/guess/prompt",
            "Keep the recorded number out of the prompt and the scene's title and question.",
        ),
    ])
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

#[cfg(test)]
mod tests {
    use super::states;

    #[test]
    fn a_result_is_recognised_in_its_usual_spellings() {
        for text in ["It read 8.62 m.", "La cote de 8,62 m", "(8.62)"] {
            assert!(states(text, 8.62), "{text}");
        }
        assert!(states("35,545.6 feet per second", 35545.6));
        for text in ["18.62 m", "8.6 m", "In 1910, no number", ""] {
            assert!(!states(text, 8.62), "{text}");
        }
    }
}
