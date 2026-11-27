# MCQ Bulk Upload — CSV Format

Admins upload questions in bulk from the admin dashboard
(MCQ Management → CSV bulk upload). The dashboard parses the CSV in
the browser, validates every row, and writes the valid rows to the
`questions` collection (admin-only write, per `firestore.rules`).
Invalid rows are reported back and skipped — a bad row never blocks
the good ones, and nothing is written until validation passes for
that row.

## Columns (header row required, exact names)

| Column | Required | Format / rules |
|---|---|---|
| `questionText` | yes | Plain text. Keep under ~1000 characters. |
| `optionA` | yes | Non-empty. |
| `optionB` | yes | Non-empty. |
| `optionC` | yes | Non-empty. |
| `optionD` | yes | Non-empty. |
| `correctAnswer` | yes | One of `A`, `B`, `C`, `D` (case-insensitive). Stored as `correctAnswerIndex` (0–3). |
| `explanation` | no | Shown after submission / in review. May be empty. |
| `subjectId` | yes* | Firestore id of an existing `subjects` doc. |
| `chapterId` | yes* | Firestore id of an existing `chapters` doc. |
| `topicId` | no | Firestore id of a `topics` doc, or empty. |
| `courseId` | no | Firestore id of a `courses` doc, or empty (for course tests). |
| `questionImagePath` | no | Storage path of an already-uploaded image, e.g. `question-images/q-123/fig.png`. Upload images first (MCQ Management → Upload question image), then reference the path here. Leave empty for text-only questions. |
| `questionType` | no | `mcq` (default), `image-mcq`, or `previous-year`. `image-mcq` requires `questionImagePath`. |
| `marks` | no | Number, default `1`. |
| `negativeMarks` | no | Number, default `0`. |

\* At least one scope is required: `subjectId` is required; `chapterId`
is required for chapter-wise tests (use the subject's chapter id).
`topicId`/`courseId` are optional refinements.

## Rules

- UTF-8, comma-separated, double-quote fields that contain commas,
  quotes, or newlines (standard RFC 4180 CSV).
- One question per row. No blank rows (trailing blank lines are ignored).
- `correctAnswer` must be exactly one of A/B/C/D; anything else rejects
  the row.
- All four options must be non-empty and distinct.
- `subjectId` / `chapterId` / `topicId` / `courseId`, when given, must
  reference existing documents — the dashboard checks this before
  writing and reports unknown ids per row.
- `marks` / `negativeMarks` must be numbers ≥ 0.
- Maximum **500 rows per file** (upload in batches for larger banks).
- The dashboard sets `published: true` only if the admin confirms
  publish on import; otherwise questions import as drafts
  (`published: false`) for review.

## Sample CSV

```csv
questionText,optionA,optionB,optionC,optionD,correctAnswer,explanation,subjectId,chapterId,topicId,courseId,questionImagePath,questionType,marks,negativeMarks
Which cell carries oxygen in blood?,Platelet,Red blood cell,White blood cell,Plasma cell,B,Red blood cells carry oxygen via haemoglobin.,haematology,cbc,,, ,mcq,1,0
What is the normal adult haemoglobin range for men?,10-12 g/dL,13-17 g/dL,18-22 g/dL,8-10 g/dL,B,Normal adult male Hb is approximately 13-17 g/dL.,haematology,cbc,,, ,mcq,1,0.25
Identify the cell shown in the image.,Neutrophil,Lymphocyte,Monocyte,Eosinophil,A,The lobed nucleus identifies a neutrophil.,haematology,cbc,,,"question-images/sample-q3/neutrophil.png",image-mcq,2,0
```

Notes on the sample: the third row is an image-based MCQ — the image
must already exist at the given Storage path, and `questionType` is
`image-mcq`. The second row uses negative marking (`0.25`).

## What the import writes (per row)

```json
{
  "questionText": "…",
  "options": ["…", "…", "…", "…"],
  "correctAnswerIndex": 1,
  "explanation": "…",
  "subjectId": "haematology",
  "chapterId": "cbc",
  "topicId": "",
  "courseId": "",
  "questionImagePath": "",
  "questionType": "mcq",
  "marks": 1,
  "negativeMarks": 0,
  "published": true,
  "source": "csv-upload",
  "createdAt": "<server timestamp>",
  "updatedAt": "<server timestamp>"
}
```

## Errors the admin will see

| Problem | Message |
|---|---|
| Missing header / wrong column name | `Missing required column: <name>` — fix the header and re-upload |
| `correctAnswer` not A–D | `Row N: correctAnswer must be A, B, C or D` |
| Empty / duplicate option | `Row N: all four options must be non-empty and distinct` |
| Unknown subject/chapter id | `Row N: subjectId '…' does not exist` |
| `image-mcq` without image | `Row N: image-mcq requires questionImagePath` |
| > 500 rows | `File has N rows; maximum is 500 per upload` |
