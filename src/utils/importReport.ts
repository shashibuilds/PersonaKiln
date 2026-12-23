const ROUTINE = /\b(nickname|creator_notes_multilingual|source|group_only_greetings|creation_date|modification_date|use_regex)\b/i;
export function classifyImportMessages(messages: string[]): { details: string[]; warnings: string[] } {
  const details: string[] = []; const warnings: string[] = [];
  for (const raw of messages) {
    const msg = raw.replace(/defaulted to default value/gi, 'left unset');
    if (ROUTINE.test(msg) && /default|backfill|upgrade|left unset|applied/i.test(msg)) details.push(msg);
    else warnings.push(msg);
  }
  return { details, warnings };
}
export function importReportText(summary: string, details: string[], warnings: string[]): string {
  return [`# Import results`, summary,
    ...(warnings.length ? ['', '## Warnings', ...warnings.map((w) => `- ${w}`)] : []),
    ...(details.length ? ['', '## V3 defaults applied', ...details.map((d) => `- ${d}`)] : [])].join('\n');
}
