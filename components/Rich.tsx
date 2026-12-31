import type { CSSProperties, ReactNode } from "react";
import type { Block, Run } from "@/lib/rich";

const runs = (list: Run[]) => list.map((r, i) => {
  let x: ReactNode = r.s;
  if (r.u) x = <u>{x}</u>;
  if (r.i) x = <em>{x}</em>;
  if (r.b) x = <strong>{x}</strong>;
  return r.c || r.z ? <span key={i} style={{ color: r.c, fontSize: r.z ? `${r.z}em` : undefined }}>{x}</span> : <span key={i}>{x}</span>;
});

/** A run of list items; deeper levels go inside the item above them. */
function list(items: Block[], key: number): ReactNode {
  const first = items[0].li!, Tag = first.o ? "ol" : "ul", rows: [Block, Block[]][] = [];
  for (const b of items) if (b.li!.l <= first.l || !rows.length) rows.push([b, []]); else rows.at(-1)![1].push(b);
  return (
    <Tag key={key} {...(first.o && { type: first.t })}>
      {rows.map(([b, under], i) => <li key={i} {...(first.o && { value: b.li!.n })}>{runs(b.r)}{under.length > 0 && list(under, 0)}</li>)}
    </Tag>);
}

const para = (b: Block, key: number) => {
  const style: CSSProperties | undefined = b.al && { textAlign: b.al };
  return <p key={key} className={b.h ? "rich-h" : b.br ? "rich-br" : undefined} style={style}>{runs(b.r)}</p>;
};

function body(blocks: Block[]): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length;) {
    const b = blocks[i];
    let end = i + 1;
    if (b.tb) {
      while (blocks[end]?.tb?.id === b.tb.id) end++;
      const cells = blocks.slice(i, end), rows = [...new Set(cells.map((c) => c.tb!.row))];
      out.push(
        <div key={i} className="rich-table"><table><tbody>
          {rows.map((row) => {
            const here = cells.filter((c) => c.tb!.row === row), cols = [...new Set(here.map((c) => c.tb!.col))], tds: ReactNode[] = [];
            let at = 0;
            for (const col of cols) {
              const inCell = here.filter((c) => c.tb!.col === col), { span, fill } = inCell[0].tb!;
              if (col > at) tds.push(<td key={`gap${col}`} colSpan={col - at} />);
              tds.push(<td key={col} colSpan={span} style={fill ? { background: fill } : undefined}>{body(inCell.map((c) => ({ ...c, tb: undefined })))}</td>);
              at = col + span;
            }
            return <tr key={row}>{tds}</tr>;
          })}
        </tbody></table></div>);
    } else if (b.li) {
      while (blocks[end]?.li && !blocks[end].tb && (blocks[end].li!.l > b.li.l || blocks[end].li!.o === b.li.o)) end++;
      out.push(list(blocks.slice(i, end), i));
    } else out.push(para(b, i));
    i = end;
  }
  return out;
}

/** The same inside a button or a line of text: bold and colour, one line under the other, no lists or tables. */
export const RichLine = ({ blocks }: { blocks: Block[] }) => <>{blocks.map((b, i) => <span key={i} className={i ? "rich-br" : undefined}>{b.li?.m}{runs(b.r)}</span>)}</>;

/** Text as it stood in the Word file. */
export function Rich({ blocks, className }: { blocks: Block[]; className?: string }) {
  return <div className={className ? `rich ${className}` : "rich"}>{body(blocks)}</div>;
}
