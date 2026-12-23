// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

// Learning interactions shared by every layout: terms, check questions, guesses, steps and a recap.
(() => {
  "use strict";

  // Numbers in a goal are minimums. Words must match.
  function met(goal, state) {
    return Object.entries(goal).every(([key, wanted]) => (
      typeof wanted === "number" ? (state[key] ?? -Infinity) >= wanted : state[key] === wanted
    ));
  }

  // Split text around the first use of each term, in reading order.
  function splitTerms(text, terms) {
    const found = terms.map((term) => ({ term, at: text.indexOf(term.term) }))
      .filter(({ at }) => at >= 0)
      .sort((left, right) => left.at - right.at);
    const parts = [];
    let from = 0;
    for (const { term, at } of found) {
      if (at < from) continue;
      parts.push(text.slice(from, at), term);
      from = at + term.term.length;
    }
    parts.push(text.slice(from));
    return parts.filter((part) => part !== "");
  }

  // Say how a guess compared with the result and how the question went. A row can have either or both.
  function outcome({ spec, guess: made, asked = true, tries, right }, format, found) {
    const parts = [];
    if (spec) {
      parts.push(made?.result === undefined ? "No result yet."
        : `${made.value === undefined ? "No guess" : `You guessed ${format(made.value)}`}, and ${found} ${format(made.result)} ${spec.unit}.`);
    }
    if (asked) parts.push(!right ? "Question still open." : tries === 1 ? "Question right first time." : `Question right on try ${tries}.`);
    return parts.join(" ");
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { met, splitTerms, outcome };
  if (typeof document === "undefined") return;

  let serial = 0;
  const unique = (name) => `learn-${name}-${serial += 1}`;
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (text, className) => Object.assign(el("button", text, className), { type: "button" });

  // Fill a paragraph with text whose terms open their meaning underneath it.
  function explain(paragraph, text, terms, evidence) {
    const meaning = el("div", "", "learn-meaning");
    meaning.id = unique("meaning");
    meaning.hidden = true;
    let open;
    const parts = splitTerms(text, terms).map((part) => {
      if (typeof part === "string") return part;
      const node = button(part.term, "learn-term");
      node.setAttribute("aria-expanded", "false");
      node.setAttribute("aria-controls", meaning.id);
      node.addEventListener("click", () => {
        open?.setAttribute("aria-expanded", "false");
        open = open === node ? undefined : node;
        meaning.hidden = !open;
        if (!open) return;
        node.setAttribute("aria-expanded", "true");
        const line = el("p");
        line.append(el("strong", part.term), ` ${part.meaning}`);
        const source = evidence("Source for this meaning", part);
        meaning.replaceChildren(line, ...(source ? [source] : []));
      });
      return node;
    });
    paragraph.replaceChildren(...parts);
    return meaning;
  }

  // A wrong answer explains itself and leaves the question open.
  function check(spec, { evidence, language, onAnswer }) {
    const node = el("section", "", "learn-check");
    const question = el("h3", spec.question);
    question.id = unique("question");
    question.lang = language;
    node.setAttribute("aria-labelledby", question.id);
    const feedback = el("div", "", "learn-feedback");
    feedback.setAttribute("role", "status");
    feedback.lang = language;
    const choices = el("div", "", "learn-choices");
    let tries = 0;
    choices.append(...spec.options.map((option, index) => {
      const choice = button(option.text, "learn-choice");
      choice.lang = language;
      choice.addEventListener("click", () => {
        if (node.dataset.answered) return;
        const right = index === spec.answer;
        tries += 1;
        choice.classList.add(right ? "learn-right" : "learn-wrong");
        const line = el("p");
        line.append(el("strong", right ? "Yes." : "Not this one."), ` ${option.feedback}`);
        feedback.replaceChildren(line);
        if (right) {
          node.dataset.answered = "true";
          const source = evidence("Source for this answer", spec);
          if (source) feedback.append(source);
        } else {
          choice.setAttribute("aria-disabled", "true");
        }
        onAnswer?.({ right, tries });
      });
      return choice;
    }));
    node.append(question, choices, feedback);
    return node;
  }

  // The reader commits to a number first. `reveal` then sets it beside the result.
  // A recorded value is shown at once. Without one, `onShow` has to produce the result.
  function guess(spec, { format, found = "The bench measured", evidence, onChange, onSettle, onShow }) {
    const node = el("section", "", "learn-guess");
    const heading = el("h3", spec.prompt);
    heading.id = unique("guess");
    node.setAttribute("aria-labelledby", heading.id);
    const input = Object.assign(el("input"), { type: "range", min: spec.low, max: spec.high, step: spec.step, value: spec.start });
    input.setAttribute("aria-labelledby", heading.id);
    const amount = (value) => `${format(value)} ${spec.unit}`;
    const output = el("output");
    const show = () => {
      output.textContent = amount(input.value);
      input.style.setProperty("--learn-fill", `${100 * (input.value - spec.low) / (spec.high - spec.low)}%`);
      input.setAttribute("aria-valuetext", output.textContent);
    };
    const row = el("div", "", "learn-guess-row");
    row.append(input, output);
    const lock = button("Lock in my guess");
    const skip = button("Skip", "secondary");
    const actions = el("div", "", "learn-actions");
    actions.append(lock, skip);
    const result = el("div", "", "learn-result");
    result.setAttribute("role", "status");
    const self = { node, stage: "open", value: undefined, result: undefined, reveal };

    function settle(stage) {
      self.stage = stage;
      node.dataset.stage = stage;
      input.disabled = true;
      if (stage === "locked") self.value = Number(input.value);
      if (spec.value !== undefined) {
        reveal(spec.value);
        onSettle(self);
        return;
      }
      const run = button("Show the result", "learn-show");
      run.addEventListener("click", () => onShow());
      actions.replaceChildren(run);
      onSettle(self);
      if (actions.contains(run)) run.focus({ preventScroll: true });
    }

    function reveal(value) {
      if (self.result !== undefined) return;
      self.result = value;
      node.dataset.stage = "revealed";
      actions.remove();
      row.remove();
      const place = (number) => `${100 * Math.min(1, Math.max(0, (number - spec.low) / (spec.high - spec.low)))}%`;
      const scale = el("div", "", "learn-scale");
      scale.setAttribute("aria-hidden", "true");
      const line = el("p");
      if (self.value !== undefined) {
        const mark = el("span", "", "learn-mark");
        mark.style.left = place(self.value);
        scale.append(mark);
        line.append(`You guessed ${amount(self.value)}. `);
      }
      const answer = el("span", "", "learn-mark learn-mark-result");
      answer.style.left = place(value);
      scale.append(answer);
      line.append(el("strong", `${found} ${amount(value)}.`), ` ${spec.explanation}`);
      const source = evidence?.("Source for this number", spec);
      result.replaceChildren(scale, line, ...(source ? [source] : []));
    }

    input.addEventListener("input", () => {
      show();
      onChange?.(Number(input.value));
    });
    lock.addEventListener("click", () => settle("locked"));
    skip.addEventListener("click", () => settle("skipped"));
    show();
    node.append(heading, row, actions, result);
    return self;
  }

  // Steps tick themselves off, in any order, and stay ticked.
  function steps(list, { onShow }) {
    const node = el("ol", "", "learn-steps");
    const items = list.map((step) => {
      const item = el("li");
      const show = button("Show me", "learn-show");
      show.setAttribute("aria-label", `Show me: ${step.text}`);
      show.addEventListener("click", () => onShow(step.goal));
      const done = el("span", "", "learn-done");
      item.append(el("p", step.text), done, show);
      node.append(item);
      return { step, item, done, show };
    });
    return {
      node,
      update(state) {
        for (const entry of items) {
          if (entry.item.classList.contains("learn-step-done") || !met(entry.step.goal, state)) continue;
          entry.item.classList.add("learn-step-done");
          entry.done.textContent = "Done";
          entry.show.remove();
        }
      },
    };
  }

  // Compare guesses with results and offer the questions that needed another try.
  function recap(rows, { format, found = "the bench measured", onAgain }) {
    const node = el("ul", "", "learn-recap");
    node.append(...rows.map((row, index) => {
      const { title, asked = true, tries, right } = row;
      const item = el("li");
      item.append(el("strong", title), el("p", outcome(row, format, found)));
      if (asked && (!right || tries > 1)) {
        const again = button(right ? "Ask me again" : "Go to the question", "learn-show");
        again.setAttribute("aria-label", `${again.textContent}: ${title}`);
        again.addEventListener("click", () => onAgain(index));
        item.append(again);
      }
      return item;
    }));
    return node;
  }

  globalThis.ckLearn = { met, explain, check, guess, steps, recap };
})();
