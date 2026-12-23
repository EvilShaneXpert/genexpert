/**
 * The helper's conversation: the model writes commands, the app runs them, and the model answers
 * from what came back. The model is passed in as a function, so the tests can stand in for it.
 *
 * It is a small model, so it is kept on rails. A grammar only lets it write a real command or an
 * answer. It has to look something up before it answers. It can only move the app when it was asked
 * to, because given the choice it opens panels instead of finding facts. And every figure in the
 * answer is checked against what the atlas returned.
 */
import { DATASET_STATS } from '../data/index.ts';
import { ANCESTRIES, COMMANDS, TOPICS, TRAITS, onScreen, runCommand } from './lookups.ts';
import type { Looked } from './lookups.ts';

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Writes the next message, held to the grammar. `onText` gets the whole text so far. */
export type Generate = (messages: Message[], grammar: string, onText: (soFar: string) => void) => Promise<string>;

/** Rounds of commands before the model has to answer with what it has. */
const MAX_ROUNDS = 3;
const MARK = 'ANSWER: ';

const list = (o: object) => Object.keys(o).join(', ');
const lookups = Object.entries(COMMANDS).filter(([, c]) => !c.app);
const table = (rows: typeof lookups) => rows.map(([name, c]) => `${name}${c.example && `: ${c.example}`} -> ${c.help}`).join('\n');

export const SYSTEM = `You are the guide inside GeneXpert, an interactive atlas of human genetics with ${DATASET_STATS.modern} modern and ${DATASET_STATS.ancient} ancient groups. You look things up in it, work the app for the visitor, and explain what comes back in plain words.

Each message you write is either commands or an answer.

COMMANDS are one to four lines from these lists and nothing else.
To look something up, so you can answer from the results:
${table(lookups)}
To change what the visitor sees, only when they ask for that:
${table(Object.entries(COMMANDS).filter(([, c]) => c.app))}

Ancestries for rank and highlight: ${list(ANCESTRIES)}.
Rank also takes: ${list(TRAITS)}, isolation.
Topics for explain: ${list(TOPICS)}.

An ANSWER starts with "${MARK}" and is what the visitor reads.

Rules:
- Look it up before you answer, even if you think you know. Use only figures that are in the results.
- Run only the commands you need, usually one. Pick the command that matches the question, not the nearest one.
- If the atlas does not have something, say so. If a result has a note or a warning, pass it on.
- If the results do not answer the question, say that. Never answer from a result that is about something else.
- Answer in two to five short sentences of everyday English. Say what a figure means, not only the figure.
- Groups are averages of people who differ. Genes do not decide who belongs to a people, and no group is better or purer than another.`;

// ------------------------------------------------------------------ grammar

const FREE: Record<string, string> = { name: 'name', place: 'name', names: 'names', code: 'code' };
const calls = (commands: typeof lookups) => commands
  .map(([name, c]) => {
    const args = c.args.map((a, i) => {
      const one = typeof a === 'string' ? FREE[a.replace('?', '')] : `(${a.map((o) => JSON.stringify(o)).join(' | ')})`;
      const rule = i ? `"; " ${one}` : one;
      return typeof a === 'string' && a.endsWith('?') ? `(${rule})?` : rule;
    });
    return args.length ? `${JSON.stringify(name + ': ')} ${args.join(' ')}` : JSON.stringify(name);
  })
  .join(' | ');

const grammar = (root: string, commands = lookups) => `root ::= ${root}
calls ::= call ("\\n" call){0,3}
call ::= ${calls(commands)}
name ::= [^;>\\n]{1,60}
names ::= [^;>\\n]{1,160}
code ::= [A-Za-z0-9-]{1,16}
answer ::= ${JSON.stringify(MARK)} [^\\0]+`;

/** What the model may write next, as EBNF. */
export const GRAMMAR = {
  lookups: grammar('calls'),
  commands: grammar('calls', Object.entries(COMMANDS)),
  either: grammar('calls | answer'),
  answer: grammar('answer'),
};

/** Asks for something to happen on screen. shortcut: English only, add words when other languages need app control. */
const WANTS_APP = /\b(show|open|display|see|view|map|tree|pca|network|highlight|colou?r|filter|only|hide|switch|go to|take me|zoom|focus|reset|clear|side by side)\b/i;

// -------------------------------------------------------------- reading it back

/** Qwen opens with an empty thinking block even when thinking is off. */
const visible = (raw: string) => raw.replace(/^\s*<think>[\s\S]*?(<\/think>\s*|$)/, '');

interface Call {
  line: string;
  name: string;
  args: string[];
}

export function parse(raw: string): { calls: Call[] } | { answer: string } {
  const text = visible(raw).trim();
  if (text.startsWith(MARK.trim())) return { answer: text.slice(MARK.length).trim() };
  const calls = text.split('\n').flatMap((l): Call[] => {
    const line = l.trim();
    const [, name = '', rest = ''] = /^(\w+)(?::\s*(.*))?$/.exec(line) ?? [];
    const args = rest ? rest.split(';').map((a) => a.trim()) : [];
    // The grammar rules out malformed lines, but a stopped reply can end in half of one.
    const needed = COMMANDS[name]?.args.filter((a) => typeof a !== 'string' || !a.endsWith('?'));
    const valid = needed && args.length >= needed.length && args.every((a, i) => typeof needed[i] !== 'object' || needed[i].includes(a));
    return valid ? [{ line, name, args }] : [];
  });
  return calls.length ? { calls } : { answer: text };
}

/**
 * Figures in the answer that appear in none of the text the model was given. Rounding is fine; whole
 * numbers up to 12 are left alone, since "two of the three" is not a claim about the data.
 */
export function unsupported(answer: string, given: string): string[] {
  // Digits inside a code such as R1b or E-M81 are part of a name.
  const figures = (s: string) => [...s.matchAll(/(?<![\p{L}\d.,-])\d[\d,]*(?:\.\d+)?(?![\p{L}\d])/gu)].map((m) => m[0].replace(/,/g, ''));
  const known = figures(given).map(Number);
  const odd = figures(answer).filter((f) => {
    const decimals = f.split('.')[1]?.length ?? 0;
    if (!decimals && Number(f) <= 12) return false;
    return !known.some((k) => Math.abs(k - Number(f)) <= 0.5 * 10 ** -decimals + 1e-9);
  });
  return [...new Set(odd)];
}

// ------------------------------------------------------------- the conversation

export interface Reply {
  answer: string;
  looked: Looked[];
  /** Figures the atlas did not supply. */
  unsupported: string[];
  /** Pass back in with the next question. */
  history: Message[];
}

export async function ask(
  question: string,
  history: Message[],
  generate: Generate,
  on: { looked?: (all: Looked[]) => void; answer?: (soFar: string) => void } = {},
): Promise<Reply> {
  const messages: Message[] = [
    ...(history.length ? history : [{ role: 'system', content: SYSTEM } as const]),
    { role: 'user', content: `On screen: ${onScreen()}.\nVisitor: ${question}` },
  ];
  const looked: Looked[] = [];
  const ran = new Set<string>();
  for (let round = 0; ; round++) {
    // Every question gets looked up first. Even one the atlas cannot answer: it is the lookup that
    // knows the atlas holds no Rajputs and why, and the model would otherwise invent them.
    const root = round >= MAX_ROUNDS ? 'answer' : round > 0 ? 'either' : WANTS_APP.test(question) ? 'commands' : 'lookups';
    const raw = await generate(messages, GRAMMAR[root], (soFar) => {
      const text = visible(soFar);
      if (text.startsWith(MARK)) on.answer?.(text.slice(MARK.length));
    });
    messages.push({ role: 'assistant', content: raw });
    const said = parse(raw);
    if ('answer' in said) {
      const given = messages.filter((m) => m.role !== 'assistant').map((m) => m.content).join('\n');
      return { answer: said.answer, looked, unsupported: unsupported(said.answer, given), history: messages };
    }
    const fresh = said.calls.filter((c) => !ran.has(c.line) && ran.add(c.line));
    const results = fresh.map((c) => {
      const result = runCommand(c.name, c.args);
      looked.push(result);
      return `[${c.line}]\n${result.text}`;
    });
    on.looked?.([...looked]);
    // Nothing to explain when it only moved the app, so the app reports that itself.
    if (fresh.length && fresh.every((c) => COMMANDS[c.name].app))
      return { answer: results.map((r) => r.slice(r.indexOf('\n') + 1)).join(' '), looked, unsupported: [], history: messages };
    // Asking for the same thing again means it is stuck, so the next message has to be the answer.
    if (!fresh.length) round = MAX_ROUNDS - 1;
    messages.push({
      role: 'user',
      content: `RESULTS\n${results.join('\n\n') || 'You already have these results.'}\n\nThe visitor asked: ${question}\nAnswer now, or run more commands if something is missing.`,
    });
  }
}

/** The last two questions with their answers, for when the conversation outgrows the model's memory. */
export function shorten(history: Message[]): Message[] {
  const asked = history.flatMap((m, i) => (m.role === 'user' && m.content.startsWith('On screen:') ? [i] : []));
  return [
    ...history.slice(0, 1),
    ...asked.slice(-2).flatMap((start) => {
      const end = asked.find((i) => i > start) ?? history.length;
      return [history[start], history[end - 1]];
    }),
  ];
}
