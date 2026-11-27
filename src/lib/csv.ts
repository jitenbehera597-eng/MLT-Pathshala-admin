import Papa from "papaparse";
import type { Question } from "./types";

/** Question CSV format (header row required):
 * question,optionA,optionB,optionC,optionD,correctOption,explanation,subjectId,chapterId,imageUrl,marks,negativeMarks
 * - correctOption: A | B | C | D
 * - explanation, chapterId, imageUrl, marks, negativeMarks are optional
 * - marks defaults to 1, negativeMarks defaults to 0
 * - imageUrl may be a Firebase Storage URL uploaded via the Questions page
 */
export const QUESTION_CSV_HEADERS = ["question","optionA","optionB","optionC","optionD","correctOption","explanation","subjectId","chapterId","imageUrl","marks","negativeMarks"];
export const QUESTION_CSV_SAMPLE = [
  QUESTION_CSV_HEADERS.join(","),
  `"What is the normal haemoglobin level in adult males?","12-14 g/dL","13-17 g/dL","10-12 g/dL","15-19 g/dL",B,"Adult male Hb is typically 13-17 g/dL.",haematology,chapter-1,,1,0.25`,
  `"Which stain is used for acid-fast bacilli?","Gram stain","Ziehl-Neelsen stain","Giemsa stain","Leishman stain",B,"Ziehl-Neelsen is the AFB stain.",microbiology,chapter-2,,1,0.25`,
].join("\n");

export interface CsvRowResult { row: Omit<Question, "id" | "createdAt">; line: number; }
export interface CsvParseResult { valid: CsvRowResult[]; errors: string[]; }

export function parseQuestionCsv(text: string): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
  const valid: CsvRowResult[] = []; const errors: string[] = [];
  if (parsed.errors.length) parsed.errors.forEach((e) => errors.push(`CSV parse error (row ${e.row ?? "?"}): ${e.message}`));
  parsed.data.forEach((r, i) => {
    const line = i + 2;
    const req = ["question","optionA","optionB","optionC","optionD","correctOption","subjectId"];
    for (const f of req) if (!r[f]?.trim()) { errors.push(`Line ${line}: missing required field "${f}".`); return; }
    const correct = r.correctOption.trim().toUpperCase();
    if (!["A","B","C","D"].includes(correct)) { errors.push(`Line ${line}: correctOption must be A, B, C or D.`); return; }
    valid.push({ line, row: {
      question: r.question.trim(), optionA: r.optionA.trim(), optionB: r.optionB.trim(),
      optionC: r.optionC.trim(), optionD: r.optionD.trim(), correctOption: correct as Question["correctOption"],
      explanation: r.explanation?.trim() || "", subjectId: r.subjectId.trim(),
      chapterId: r.chapterId?.trim() || "", imageUrl: r.imageUrl?.trim() || "",
      marks: Number(r.marks) || 1, negativeMarks: Number(r.negativeMarks) || 0,
    }});
  });
  return { valid, errors };
}
export function downloadText(filename: string, text: string, mime = "text/csv") {
  const blob = new Blob([text], { type: mime }); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
