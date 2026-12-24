# Interactive quizzes in NoteComplete

Ask a connected agent to create a quiz with `write_quiz`. Open the resulting **.ncstudy** file in NoteComplete. The quiz opens in the reader, and progress is saved locally under **Study → Saved resources**. Reopening the same file resumes that attempt on the same device. The source notebook stays unchanged.

> Make me a ten-question interactive quiz about timers from pages 4–9 of this notebook. Include two questions where several choices are correct. Give a short explanation after each answer. Use write_quiz and return the .ncstudy file.

## Authoring with MCP

Use `note_outline`, `page_text` and, when needed, `page_image` to check the source. Call `write_quiz` once with the following argument shape.

```json
{
  "title": "Timer fundamentals",
  "questions": [
    {
      "question": "A timer ticks at 1 kHz. How long is one tick?",
      "options": ["1 s", "1 ms", "1 μs", "10 ms"],
      "answer": 1,
      "explanation": "A thousand ticks take one second, so one tick takes one millisecond."
    },
    {
      "question": "Which changes would halve a timer's tick frequency?",
      "options": [
        "Halve the input frequency",
        "Halve the clock division factor",
        "Double the clock division factor",
        "Double the input frequency"
      ],
      "answers": [0, 2],
      "explanation": "Tick frequency equals input frequency divided by the clock division factor."
    }
  ]
}
```

- Supply either `answer` or `answers` per question. Indexes start at **0** and must point to distinct options. Multiple correct choices enable the **Check answer** button. A single correct choice is graded when selected.
- Use plausible alternatives and vary the position of correct answers. Add a short `explanation` string for feedback after submission.
- An optional `source` object accepts a **one-based** `page` from 1 to 1,000,000 and an optional `quote`. Use only a page and quote you have verified. The pack carries this citation without a notebook path.
- Omit `out` for a new file in the NoteComplete library. An explicit `out` must end in `.ncstudy`. Existing files require `overwrite: true`. Regenerating a file creates a fresh quiz ID and starts a separate attempt.
- The response gives the written path and question count. Return that file to the user. For a printable worksheet or an Anki deck, follow the user's requested format instead.

## Limits and portability

The writer accepts 1–500 questions with 2–9 distinct choices per question. It trims surrounding whitespace and limits the title to 200 UTF-16 code units, each prompt and explanation to 8,192, each option to 2,048 and each source quote to 400. The final UTF-8 JSON file must fit within 8 MiB. Split longer assessments into separate quizzes.

The file is a version 1 `notecomplete-study` pack with `interactive: true` and a single quiz. It contains the answer key in readable JSON. It is suitable for self-study, and anyone receiving the file can inspect the key. It carries no conversation, saved attempt, note fingerprint or source document. The reader keeps responses separate from the portable file. Older readers may show their usual study import dialog.
