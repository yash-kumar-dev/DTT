from docx import Document
from pathlib import Path

def cell_text(cell):
    parts=[]
    for p in cell.paragraphs:
        if p.text.strip(): parts.append(p.text)
    for t in cell.tables:
        for row in t.rows:
            for c in row.cells:
                z=cell_text(c)
                if z: parts.append(z)
    return '\n'.join(parts)

def dump(path, out):
    d=Document(path)
    lines=[f'SOURCE: {path}',f'SECTIONS: {len(d.sections)}',f'PARAGRAPHS: {len(d.paragraphs)}',f'TABLES: {len(d.tables)}',f'INLINE_SHAPES: {len(d.inline_shapes)}']
    for i,s in enumerate(d.sections):
        lines.append(f'SECTION {i+1}: page={s.page_width/914400:.2f}x{s.page_height/914400:.2f}in margins={s.top_margin/914400:.2f},{s.right_margin/914400:.2f},{s.bottom_margin/914400:.2f},{s.left_margin/914400:.2f}in')
    lines.append('\n--- BODY PARAGRAPHS ---')
    for i,p in enumerate(d.paragraphs):
        if p.text.strip(): lines.append(f'P{i+1} [{p.style.name}]: {p.text}')
    lines.append('\n--- TABLES ---')
    for ti,t in enumerate(d.tables):
        lines.append(f'TABLE {ti+1}: {len(t.rows)} rows x {len(t.columns)} cols')
        for row in t.rows:
            lines.append(' | '.join(cell_text(c).replace('\n',' / ') for c in row.cells))
    lines.append('\n--- HEADERS / FOOTERS ---')
    for i,s in enumerate(d.sections):
        for kind,part in [('header',s.header),('footer',s.footer)]:
            for p in part.paragraphs:
                if p.text.strip(): lines.append(f'{kind.upper()} {i+1}: {p.text}')
    Path(out).write_text('\n'.join(lines),encoding='utf-8')
    print(out, 'written',len(lines),'lines')

dump(r'C:\Users\yash8\Downloads\report dt.docx',r'report_review\report.txt')
dump(r'C:\Users\yash8\Downloads\Project report format DTT.docx',r'report_review\format.txt')
