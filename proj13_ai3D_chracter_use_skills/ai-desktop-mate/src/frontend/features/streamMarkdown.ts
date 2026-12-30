// Stream snapshots are cumulative. Keep completed paragraphs in the DOM and
// replace only the unfinished tail. The final message gets a full render so
// tables, references and controls are bound once, using the complete answer.
export function stableMarkdownLength(text: string): number {
  let fenced = false;
  let boundary = 0;
  for (const part of text.matchAll(/```|\r?\n[ \t]*\r?\n/g)) {
    if (part[0] === '```') fenced = !fenced;
    else if (!fenced) boundary = (part.index ?? 0) + part[0].length;
  }
  return boundary;
}

export function createMarkdownStream(
  container: Element,
  render: (markdown: string, streaming: boolean) => string
) {
  let committed = '';
  const tail = document.createElement('div');
  tail.style.display = 'contents';
  container.replaceChildren(tail);
  return (text: string) => {
    // A new ReAct step or a provider correction can replace the whole answer.
    if (!text.startsWith(committed)) {
      committed = '';
      container.replaceChildren(tail);
    }
    const pending = text.slice(committed.length);
    const end = stableMarkdownLength(pending);
    if (end) {
      const block = pending.slice(0, end);
      tail.insertAdjacentHTML('beforebegin', render(block, true));
      committed += block;
    }
    tail.innerHTML = render(pending.slice(end), true) + '<span class="dws-stream-cursor"></span>';
  };
}
